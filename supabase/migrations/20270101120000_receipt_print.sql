-- 領収書の印刷（spec 9 章）。
--
-- プリンタ（Star CloudPRNT）は数秒おきに「印刷するものはあるか」をサーバへ聞きに来る。
-- プリンタはログインできないので、専用トークンを引数に取る security definer の RPC だけを anon に開ける。
-- secret key を使わないのは領収書ページ（8 章）と同じ理由。
--
-- 追加のみ。既存のテーブル・関数には触れない。

-- ---------------------------------------------------------------------------
-- プリンタ
-- ---------------------------------------------------------------------------
-- 1 台だけの前提。主キーを true 固定にして 2 行目を作れないようにする。
create table public.receipt_printer (
  id           boolean primary key default true check (id),
  token_hash   text,
  status_code  text,
  last_seen_at timestamptz
);

comment on table public.receipt_printer is '領収書プリンタの接続状態。常に 1 行。';
comment on column public.receipt_printer.token_hash is
  'プリンタ用トークンの SHA-256。平文は発行時に一度だけ返し、保存しない。null なら未設定。';
comment on column public.receipt_printer.status_code is
  'プリンタが最後に報告した状態（例: 200 OK / 410 Out of paper.）。';

insert into public.receipt_printer default values;

alter table public.receipt_printer enable row level security;

create policy "receipt_printer_select_authenticated" on public.receipt_printer
  for select to authenticated
  using (true);

-- 状態だけ見せ、トークンのハッシュは誰にも見せない（RLS では列単位の制限ができない）
revoke all on public.receipt_printer from anon, authenticated;
grant select (id, status_code, last_seen_at) on public.receipt_printer to authenticated;

-- ---------------------------------------------------------------------------
-- 印刷待ち
-- ---------------------------------------------------------------------------
create table public.print_jobs (
  id           uuid primary key default gen_random_uuid(),
  receipt_id   uuid not null references public.receipts (id) on delete cascade,
  status       text not null default 'queued'
                 check (status in ('queued', 'printing', 'printed', 'failed', 'unknown')),
  is_reprint   boolean not null,
  error        text,
  requested_by uuid references public.staff (id) on delete set null,
  created_at   timestamptz not null default now(),
  sent_at      timestamptz,
  finished_at  timestamptz
);

comment on table public.print_jobs is
  '領収書の印刷待ちと結果。会計取り消しで領収書ごと消えるので、取り消した会計は印刷されない。';
comment on column public.print_jobs.status is
  'unknown はデータを渡した後に完了報告が来なかったもの。紙が出た可能性がある。';
comment on column public.print_jobs.is_reprint is 'true なら紙面に「再発行」と印字する。';

-- ボタンの連打や 2 人同時の操作で同じ領収書が 2 枚出ないようにする
create unique index print_jobs_one_active_per_receipt
  on public.print_jobs (receipt_id)
  where status in ('queued', 'printing');

create index print_jobs_receipt_idx on public.print_jobs (receipt_id);

alter table public.print_jobs enable row level security;

-- 書き込みは下の RPC（security definer）経由だけなのでポリシーを作らない
create policy "print_jobs_select_authenticated" on public.print_jobs
  for select to authenticated
  using (true);

-- /floor で「印刷待ち → 印刷済み」を即時に出すため
alter publication supabase_realtime add table public.print_jobs;

-- ---------------------------------------------------------------------------
-- 内部ヘルパ（anon / authenticated には公開しない）
-- ---------------------------------------------------------------------------
create function public.assert_printer_token(printer_token text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.receipt_printer
     where token_hash = encode(sha256(convert_to(printer_token, 'UTF8')), 'hex')
  ) then
    raise exception 'プリンタの認証に失敗しました' using errcode = '28000';
  end if;
end;
$$;

-- 放置された印刷待ちを片付ける。
-- 電源を切っている間に溜まった分が翌日の開店時にまとめて出てくると、誰の領収書か分からなくなる。
create function public.expire_print_jobs()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.print_jobs
     set status      = case status when 'queued' then 'failed' else 'unknown' end,
         error       = case status when 'queued' then '時間切れ' else '完了報告なし' end,
         finished_at = now()
   where (status = 'queued'   and created_at < now() - interval '10 minutes')
      or (status = 'printing' and sent_at    < now() - interval '2 minutes');
$$;

-- ---------------------------------------------------------------------------
-- admin 用: プリンタのトークン発行
-- ---------------------------------------------------------------------------
create function public.issue_printer_token()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_token text;
begin
  if not public.is_admin() then
    raise exception 'プリンタを設定する権限がありません';
  end if;

  new_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');

  update public.receipt_printer
     set token_hash   = encode(sha256(convert_to(new_token, 'UTF8')), 'hex'),
         status_code  = null,
         last_seen_at = null
   where id;

  return new_token;
end;
$$;

comment on function public.issue_printer_token() is
  'プリンタ用トークンを作り直して平文を返す（この 1 回しか見られない）。前のトークンは使えなくなる。';

-- ---------------------------------------------------------------------------
-- スタッフ用: 印刷
-- ---------------------------------------------------------------------------
-- 宛名の確定・採番・印刷待ちへの登録を 1 トランザクションで行う。
-- お客様が先に QR から確定していれば、その内容をそのまま印刷する（渡した宛名は使わない）。
create function public.print_receipt(target_payment_id uuid, addressee text default '')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  token_value text;
  target      public.receipts%rowtype;
  seen_at     timestamptz;
  job_id      uuid;
begin
  -- スタッフかどうか・会計の有無・0 円の判定は issue_receipt が行う
  token_value := public.issue_receipt(target_payment_id);

  -- 番号を払い出す前に確かめる。印刷できないのに宛名が確定してしまうのを避ける
  select last_seen_at into seen_at from public.receipt_printer;
  if seen_at is null or seen_at < now() - interval '2 minutes' then
    raise exception 'プリンタが応答していません。電源と Wi-Fi を確認してください';
  end if;

  select * into target
    from public.receipts
   where payment_id = target_payment_id
   for update;

  if target.finalized_at is null then
    perform public.finalize_receipt(token_value, addressee);
  end if;

  perform public.expire_print_jobs();

  select id into job_id
    from public.print_jobs
   where receipt_id = target.id
     and status in ('queued', 'printing');
  if found then
    return job_id;
  end if;

  insert into public.print_jobs (receipt_id, is_reprint, requested_by)
  values (
    target.id,
    exists (
      select 1 from public.print_jobs
       where receipt_id = target.id
         and status in ('printed', 'unknown')
    ),
    auth.uid()
  )
  returning id into job_id;

  return job_id;
end;
$$;

comment on function public.print_receipt(uuid, text) is
  '領収書を確定（未確定のときだけ）して印刷待ちに入れ、ジョブの id を返す。2 枚目以降は「再発行」。';

-- ---------------------------------------------------------------------------
-- プリンタ用（anon + トークン）
-- ---------------------------------------------------------------------------
-- 状態を記録し、渡せるジョブがあればその id を返す。なければ null。
create function public.printer_poll(printer_token text, printer_status text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  status_value text := left(coalesce(printer_status, ''), 100);
begin
  perform public.assert_printer_token(printer_token);

  -- 数秒おきに呼ばれるので、変化がなければ 30 秒に 1 回だけ書く
  update public.receipt_printer
     set status_code = status_value, last_seen_at = now()
   where status_code is distinct from status_value
      or last_seen_at is null
      or last_seen_at < now() - interval '30 seconds';

  perform public.expire_print_jobs();

  -- 用紙切れなどの間は渡さず、直ったら続きから印刷する
  if status_value not like '2%' then
    return null;
  end if;

  if exists (select 1 from public.print_jobs where status = 'printing') then
    return null;
  end if;

  return (
    select id from public.print_jobs
     where status = 'queued'
     order by created_at, id
     limit 1
  );
end;
$$;

comment on function public.printer_poll(text, text) is
  'プリンタの定期問い合わせ。状態を記録し、次に印刷するジョブの id を返す。';

-- 印刷中のジョブも返す。通信が途切れたプリンタが同じジョブを取り直すことがあるため。
create function public.printer_take_job(printer_token text, job_id uuid)
returns table (
  number              text,
  addressee           text,
  receipt_date        date,
  amount              integer,
  tax                 integer,
  issuer_name         text,
  issuer_address      text,
  issuer_phone        text,
  registration_number text,
  is_reprint          boolean
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_printer_token(printer_token);

  return query
  with taken as (
    update public.print_jobs j
       set status = 'printing', sent_at = now()
     where j.id = job_id
       and j.status in ('queued', 'printing')
    returning j.receipt_id, j.is_reprint
  )
  select r.number, r.addressee, r.receipt_date, r.amount, r.tax,
         r.issuer_name, r.issuer_address, r.issuer_phone, r.registration_number,
         t.is_reprint
    from taken t
    join public.receipts r on r.id = t.receipt_id;
end;
$$;

comment on function public.printer_take_job(text, uuid) is
  'ジョブを印刷中にして、紙面に載せる内容を返す。';

-- 結果の報告。プリンタは応答がないと同じ報告を繰り返すので、確定済みなら何もしない。
create function public.printer_finish_job(printer_token text, job_id uuid, result_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  code_value text    := left(coalesce(result_code, ''), 100);
  -- 公式マニュアルに成功は「OK」とする箇所と「200 OK」とする箇所があるため、両方を受ける
  succeeded  boolean := code_value = 'OK' or code_value like '2%';
begin
  perform public.assert_printer_token(printer_token);

  update public.print_jobs
     set status      = case when succeeded then 'printed' else 'failed' end,
         error       = case when succeeded then null else code_value end,
         finished_at = now()
   where id = job_id
     and status in ('queued', 'printing', 'unknown');
end;
$$;

comment on function public.printer_finish_job(text, uuid, text) is
  '印刷結果を記録する。確定済みのジョブへの再報告は無視する。';

-- ---------------------------------------------------------------------------
-- 実行権限
-- ---------------------------------------------------------------------------
-- 新規関数には anon への EXECUTE が既定で付くので、剥がしてから必要な分だけ付け直す
revoke execute on function public.assert_printer_token(text)           from public, anon, authenticated;
revoke execute on function public.expire_print_jobs()                  from public, anon, authenticated;
revoke execute on function public.issue_printer_token()                from public, anon, authenticated;
revoke execute on function public.print_receipt(uuid, text)            from public, anon, authenticated;
revoke execute on function public.printer_poll(text, text)             from public, anon, authenticated;
revoke execute on function public.printer_take_job(text, uuid)         from public, anon, authenticated;
revoke execute on function public.printer_finish_job(text, uuid, text) from public, anon, authenticated;

grant execute on function public.issue_printer_token()                 to authenticated;
grant execute on function public.print_receipt(uuid, text)             to authenticated;
grant execute on function public.printer_poll(text, text)              to anon;
grant execute on function public.printer_take_job(text, uuid)          to anon;
grant execute on function public.printer_finish_job(text, uuid, text)  to anon;
