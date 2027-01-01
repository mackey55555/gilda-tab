#!/usr/bin/env bash
# 領収書の印刷（receipt_printer / print_jobs / print_receipt / printer_* RPC）を
# Supabase の API 経由で確認する。プリンタの動きは RPC を直接呼んで再現する。
# テストユーザー2名とテストデータを作り、最後に「このスクリプトが作った行」だけを削除する。
# 実行: bash scripts/verify-print.sh   （要: curl, jq, .env.local）
#
# 次のどちらかなら運用中のものを壊すため中断する。
#   - open な営業日がある
#   - プリンタのトークンが発行済み（テストはトークンを作り直すので、実機がつながらなくなる）
# 領収書番号のカウンタの扱いは verify-receipt.sh と同じ。
set -uo pipefail
cd "$(dirname "$0")/.."

set -a; . ./.env.local; set +a
URL="$NEXT_PUBLIC_SUPABASE_URL"
PUB="$NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"
SECRET="${SUPABASE_SECRET_KEY:-}"
[ -z "$SECRET" ] && { echo "secret key が見つかりません"; exit 1; }

PASS=0; FAIL=0
BODY=""; CODE=""

rest() { # rest METHOD PATH TOKEN [DATA]   TOKEN が空なら anon（publishable key のみ）
  local m=$1 p=$2 tok=$3 data=${4:-}
  local args=(-s -X "$m" "$URL/rest/v1$p" -H "apikey: $PUB" -H "Content-Type: application/json"
              -H "Prefer: return=representation" -w $'\n%{http_code}')
  [ -n "$tok" ] && args+=(-H "Authorization: Bearer $tok")
  [ -n "$data" ] && args+=(-d "$data")
  local out; out=$(curl "${args[@]}")
  CODE=$(printf '%s' "$out" | tail -n1)
  BODY=$(printf '%s' "$out" | sed '$d')
}

admin_rest() { # admin_rest METHOD PATH [DATA]
  local m=$1 p=$2 data=${3:-}
  local args=(-s -X "$m" "$URL/rest/v1$p" -H "apikey: $SECRET" -H "Authorization: Bearer $SECRET"
              -H "Content-Type: application/json" -H "Prefer: return=representation" -w $'\n%{http_code}')
  [ -n "$data" ] && args+=(-d "$data")
  local out; out=$(curl "${args[@]}")
  CODE=$(printf '%s' "$out" | tail -n1)
  BODY=$(printf '%s' "$out" | sed '$d')
}

check() {
  if [ "$2" = "0" ]; then PASS=$((PASS+1)); printf '  OK   %s\n' "$1"
  else FAIL=$((FAIL+1)); printf '  NG   %s\n       -> %s\n' "$1" "$3"; fi
}
ok() { [ "$1" ] && echo 0 || echo 1; }
rpc() { rest POST "/rpc/$1" "$2" "$3"; }

admin_rest GET "/business_days?status=eq.open&select=id"
if [ "$(printf '%s' "$BODY" | jq 'length')" != "0" ]; then
  echo "open な営業日が既にあります。運用中のデータを壊さないため中断します。"
  exit 1
fi

admin_rest GET "/receipt_printer?select=token_hash"
if [ "$CODE" != "200" ] || [ "$(printf '%s' "$BODY" | jq -r '.[0].token_hash')" != "null" ]; then
  echo "プリンタが設定済みか、状態を確認できません。実機の接続を切らないため中断します。"
  exit 1
fi

TODAY=$(TZ=Asia/Tokyo date +%F)
admin_rest GET "/receipt_counters?receipt_date=eq.$TODAY&select=last_seq"
COUNTER_BEFORE=$(printf '%s' "$BODY" | jq -r '.[0].last_seq // "none"')
ISSUED_NUMBERS=0

ADMIN_ID=""; STAFF_ID=""; BD_ID=""; TAB_IDS=(); PAY_IDS=()
cleanup() {
  echo
  echo "=== 後片付け（このスクリプトが作った行のみ） ==="
  if [ ${#PAY_IDS[@]} -gt 0 ]; then
    local pays; pays=$(IFS=,; echo "${PAY_IDS[*]}")
    admin_rest DELETE "/receipts?payment_id=in.($pays)" >/dev/null
  fi
  if [ ${#TAB_IDS[@]} -gt 0 ]; then
    local tabs; tabs=$(IFS=,; echo "${TAB_IDS[*]}")
    admin_rest DELETE "/order_items?tab_id=in.($tabs)" >/dev/null
    admin_rest DELETE "/tabs?id=in.($tabs)" >/dev/null
  fi
  if [ ${#PAY_IDS[@]} -gt 0 ]; then
    admin_rest DELETE "/payments?id=in.($(IFS=,; echo "${PAY_IDS[*]}"))" >/dev/null
  fi
  [ -n "$BD_ID" ] && admin_rest DELETE "/business_days?id=eq.$BD_ID" >/dev/null
  # 中断条件により、開始時は必ず未設定だった
  admin_rest PATCH "/receipt_printer?id=eq.true" '{"token_hash":null,"status_code":null,"last_seen_at":null}' >/dev/null
  for uid in "$ADMIN_ID" "$STAFF_ID"; do
    [ -n "$uid" ] && curl -s -X DELETE "$URL/auth/v1/admin/users/$uid" \
      -H "apikey: $SECRET" -H "Authorization: Bearer $SECRET" >/dev/null
  done

  admin_rest GET "/receipt_counters?receipt_date=eq.$TODAY&select=last_seq"
  local now; now=$(printf '%s' "$BODY" | jq -r '.[0].last_seq // "none"')
  local expected
  if [ "$COUNTER_BEFORE" = "none" ]; then expected=$ISSUED_NUMBERS; else expected=$((COUNTER_BEFORE + ISSUED_NUMBERS)); fi
  if [ "$ISSUED_NUMBERS" = "0" ]; then
    :
  elif [ "$now" = "$expected" ]; then
    if [ "$COUNTER_BEFORE" = "none" ]; then
      admin_rest DELETE "/receipt_counters?receipt_date=eq.$TODAY" >/dev/null
    else
      admin_rest PATCH "/receipt_counters?receipt_date=eq.$TODAY" "{\"last_seq\":$COUNTER_BEFORE}" >/dev/null
    fi
    echo "  receipt_counters($TODAY) をテスト前の値（${COUNTER_BEFORE}）へ戻しました"
  else
    echo "  ⚠ receipt_counters($TODAY) がテスト中に他から進んでいます（${now}）。番号重複を避けるため戻しません"
  fi

  admin_rest GET "/receipts?select=id"
  printf '  残 receipts %s 件\n' "$(printf '%s' "$BODY" | jq 'length')"
}
trap cleanup EXIT

echo "=== セットアップ ==="
mkuser() {
  curl -s -X POST "$URL/auth/v1/admin/users" -H "apikey: $SECRET" -H "Authorization: Bearer $SECRET" \
    -H "Content-Type: application/json" \
    -d "{\"email\":\"$1\",\"password\":\"gilda-test-pw-9182\",\"email_confirm\":true,\"user_metadata\":{\"name\":\"$2\"}}" \
  | jq -r '.id // "ERR"'
}
login() {
  curl -s -X POST "$URL/auth/v1/token?grant_type=password" -H "apikey: $PUB" -H "Content-Type: application/json" \
    -d "{\"email\":\"$1\",\"password\":\"gilda-test-pw-9182\"}" | jq -r '.access_token // "ERR"'
}
ADMIN_ID=$(mkuser "print-admin@example.com" "印刷テスト管理者")
STAFF_ID=$(mkuser "print-staff@example.com" "印刷テストスタッフ")
admin_rest PATCH "/staff?id=eq.$ADMIN_ID" '{"role":"admin"}' >/dev/null
ATOK=$(login "print-admin@example.com")
STOK=$(login "print-staff@example.com")

rest POST "/business_days" "$STOK" '{}'
BD_ID=$(printf '%s' "$BODY" | jq -r '.[0].id')

newtab() {
  rest POST "/tabs" "$STOK" "{\"business_day_id\":\"$BD_ID\"}"
  local id; id=$(printf '%s' "$BODY" | jq -r '.[0].id')
  TAB_IDS+=("$id"); printf '%s' "$id"
}
additem() { # additem TAB_ID PRICE
  rest POST "/order_items" "$STOK" \
    "{\"tab_id\":\"$1\",\"product_id\":null,\"name_snapshot\":\"テスト\",\"price_snapshot\":$2,\"staff_id\":\"$STAFF_ID\"}"
}
settle() { # settle TAB_ID -> payment id（PAY_IDS にも積む）
  rpc settle_tabs "$STOK" "{\"tab_ids\":[\"$1\"]}"
  local id; id=$(printf '%s' "$BODY" | tr -d '"')
  PAY_IDS+=("$id"); printf '%s' "$id"
}

newpay() { # newpay PRICE -> PAY に会計 id。$( ) で呼ぶと配列への追加が消えるので直接呼ぶ
  newtab >/dev/null; local tab=${TAB_IDS[-1]}
  additem "$tab" "$1"
  settle "$tab" >/dev/null; PAY=${PAY_IDS[-1]}
}
val() { printf '%s' "$BODY" | tr -d '"'; }
print() { rpc print_receipt "$STOK" "{\"target_payment_id\":\"$1\",\"addressee\":\"${2:-}\"}"; }
poll() { rpc printer_poll "" "{\"printer_token\":\"$PTOK\",\"printer_status\":\"${1:-200 OK}\"}"; }
take() { rpc printer_take_job "" "{\"printer_token\":\"$PTOK\",\"job_id\":\"$1\"}"; }
finish() { rpc printer_finish_job "" "{\"printer_token\":\"$PTOK\",\"job_id\":\"$1\",\"result_code\":\"$2\"}"; }
job() { rest GET "/print_jobs?id=eq.$1&select=status,is_reprint,error" "$STOK"; }
jobis() { [ "$(printf '%s' "$BODY" | jq -r ".[0].$1")" = "$2" ] && echo y; }
numbered() { ISSUED_NUMBERS=$((ISSUED_NUMBERS + 1)); }

newpay 3300; PAY_A=$PAY

echo
echo "=== 権限 ==="
for t in receipt_printer print_jobs; do
  rest GET "/$t?select=id" ""
  check "anon は $t を読めない" "$(ok "$( [ "$CODE" != "200" ] || [ "$BODY" = "[]" ] && echo y)")" "$CODE $BODY"
done
rest GET "/receipt_printer?select=status_code,last_seen_at" "$STOK"
check "スタッフはプリンタの状態を読める" "$(ok "$([ "$(printf '%s' "$BODY" | jq 'length')" = "1" ] && echo y)")" "$CODE $BODY"
rest GET "/receipt_printer?select=token_hash" "$ATOK"
check "admin でもトークンのハッシュは読めない" "$(ok "$([ "$CODE" != "200" ] && echo y)")" "$CODE $BODY"
rest PATCH "/receipt_printer?id=eq.true" "$ATOK" '{"status_code":"x"}'
check "admin でもプリンタの状態を直接は書けない" "$(ok "$([ "$CODE" != "200" ] && echo y)")" "$CODE $BODY"
rpc issue_printer_token "$STOK" '{}'
check "スタッフはトークンを発行できない" "$(ok "$([ "$CODE" != "200" ] && echo y)")" "$CODE $BODY"
rpc print_receipt "" "{\"target_payment_id\":\"$PAY_A\"}"
check "anon は印刷できない" "$(ok "$([ "$CODE" != "200" ] && echo y)")" "$CODE $BODY"
for f in 'assert_printer_token {"printer_token":"x"}' 'expire_print_jobs {}'; do
  rpc "${f%% *}" "" "${f#* }"
  check "anon は内部ヘルパ ${f%% *} を実行できない" \
    "$(ok "$(printf '%s' "$BODY" | grep -q 'permission denied' && echo y)")" "$CODE $BODY"
done

echo
echo "=== プリンタの認証 ==="
rpc issue_printer_token "$ATOK" '{}'; PTOK_OLD=$(val)
check "admin がトークンを発行できる（64 桁の 16 進）" "$(ok "$([[ "$PTOK_OLD" =~ ^[0-9a-f]{64}$ ]] && echo y)")" "$CODE"
rpc issue_printer_token "$ATOK" '{}'; PTOK=$(val)
NONE="00000000-0000-0000-0000-000000000000"
for bad in wrong "$PTOK_OLD"; do
  rpc printer_poll "" "{\"printer_token\":\"$bad\",\"printer_status\":\"200 OK\"}"
  check "誤った・古いトークンの問い合わせは拒否" "$(ok "$([ "$CODE" != "200" ] && echo y)")" "$CODE $BODY"
done
rpc printer_take_job "" "{\"printer_token\":\"wrong\",\"job_id\":\"$NONE\"}"
check "誤ったトークンでは内容を取れない" "$(ok "$([ "$CODE" != "200" ] && echo y)")" "$CODE $BODY"
rpc printer_finish_job "" "{\"printer_token\":\"wrong\",\"job_id\":\"$NONE\",\"result_code\":\"OK\"}"
check "誤ったトークンでは結果を書けない" "$(ok "$([ "$CODE" -ge 400 ] && echo y)")" "$CODE $BODY"

echo
echo "=== プリンタが応答していないとき ==="
print "$PAY_A" "テスト株式会社"
check "印刷を拒否する" "$(ok "$(printf '%s' "$BODY" | grep -q "応答していません" && echo y)")" "$CODE $BODY"
rest GET "/receipts?payment_id=eq.$PAY_A&select=finalized_at" "$STOK"
check "拒否したときは宛名も番号も確定しない" "$(ok "$([ "$(printf '%s' "$BODY" | jq '[.[] | select(.finalized_at != null)] | length')" = "0" ] && echo y)")" "$BODY"

echo
echo "=== 印刷の流れ ==="
poll
check "印刷待ちがなければ null" "$(ok "$([ "$CODE" = "200" ] && [ "$BODY" = "null" ] && echo y)")" "$CODE $BODY"
print "$PAY_A" "  テスト株式会社  "; JOB_A=$(val)
[ "$CODE" = "200" ] && numbered
check "印刷待ちに入る" "$(ok "$([ "$CODE" = "200" ] && echo y)")" "$CODE $BODY"
print "$PAY_A" "別の宛名"
check "連打しても同じジョブ" "$(ok "$([ "$(val)" = "$JOB_A" ] && echo y)")" "$BODY"
poll "410 Out of paper."
check "用紙切れの間は渡さない" "$(ok "$([ "$BODY" = "null" ] && echo y)")" "$BODY"
rest GET "/receipt_printer?select=status_code" "$STOK"
check "用紙切れがスタッフに見える" "$(ok "$(jobis status_code "410 Out of paper.")")" "$BODY"
poll
check "用紙を直すとジョブが返る" "$(ok "$([ "$(val)" = "$JOB_A" ] && echo y)")" "$BODY"
take "$JOB_A"; R=$(printf '%s' "$BODY" | jq '.[0]')
check "宛名・金額・税額が正しい" "$(ok "$([ "$(jq -r '"\(.addressee) \(.amount) \(.tax)"' <<<"$R")" = "テスト株式会社 3300 300" ] && echo y)")" "$BODY"
check "番号と発行者が入り、1 枚目は再発行ではない" \
  "$(ok "$([ "$(jq -r '(.number != null) and (.issuer_name != null) and (.is_reprint | not)' <<<"$R")" = "true" ] && echo y)")" "$BODY"
poll
check "印刷中は次を渡さない" "$(ok "$([ "$BODY" = "null" ] && echo y)")" "$BODY"
take "$JOB_A"
check "通信が切れても取り直せる" "$(ok "$([ "$(printf '%s' "$BODY" | jq 'length')" = "1" ] && echo y)")" "$BODY"
finish "$JOB_A" "200 OK"; job "$JOB_A"
check "完了報告で印刷済みになる" "$(ok "$(jobis status printed)")" "$BODY"
finish "$JOB_A" "520"; job "$JOB_A"
check "確定後の再報告は無視する" "$(ok "$(jobis status printed)")" "$BODY"
take "$JOB_A"
check "印刷済みのジョブは取れない" "$(ok "$([ "$BODY" = "[]" ] && echo y)")" "$BODY"

echo
echo "=== 再印刷 ==="
print "$PAY_A" "別の宛名"; JOB_A2=$(val)
take "$JOB_A2"; R2=$(printf '%s' "$BODY" | jq '.[0]')
check "2 枚目は再発行になる" "$(ok "$([ "$(jq -r .is_reprint <<<"$R2")" = "true" ] && echo y)")" "$BODY"
check "番号と宛名は 1 枚目と同じ" "$(ok "$([ "$(jq -c '[.number,.addressee]' <<<"$R2")" = "$(jq -c '[.number,.addressee]' <<<"$R")" ] && echo y)")" "$R2"
finish "$JOB_A2" "OK"; job "$JOB_A2"
check "結果コード OK も成功として扱う" "$(ok "$(jobis status printed)")" "$BODY"

echo
echo "=== 失敗 ==="
newpay 1100; PAY_B=$PAY
print "$PAY_B"; JOB_B=$(val); [ "$CODE" = "200" ] && numbered
take "$JOB_B"
check "宛名空欄は「上様」" "$(ok "$(jobis addressee 上様)")" "$BODY"
finish "$JOB_B" "511 Media Decoding Error"; job "$JOB_B"
check "失敗と理由が残る" "$(ok "$([ "$(jobis status failed)$(jobis error "511 Media Decoding Error")" = "yy" ] && echo y)")" "$BODY"
print "$PAY_B"; JOB_B2=$(val); job "$JOB_B2"
check "紙が出なかった分の刷り直しは再発行にしない" "$(ok "$(jobis is_reprint false)")" "$BODY"
take "$JOB_B2"
admin_rest PATCH "/print_jobs?id=eq.$JOB_B2" '{"sent_at":"2000-01-01T00:00:00Z"}'
poll; job "$JOB_B2"
check "完了報告が来なければ結果不明" "$(ok "$(jobis status unknown)")" "$BODY"
print "$PAY_B"; JOB_B3=$(val); job "$JOB_B3"
check "結果不明の後の刷り直しは再発行にする" "$(ok "$(jobis is_reprint true)")" "$BODY"
admin_rest PATCH "/print_jobs?id=eq.$JOB_B3" '{"created_at":"2000-01-01T00:00:00Z"}'
poll
check "古い印刷待ちは渡さない" "$(ok "$([ "$BODY" = "null" ] && echo y)")" "$BODY"
job "$JOB_B3"
check "古い印刷待ちは時間切れになる" "$(ok "$([ "$(jobis status failed)$(jobis error 時間切れ)" = "yy" ] && echo y)")" "$BODY"

echo
echo "=== お客様が QR で先に確定していたとき ==="
newpay 2200; PAY_C=$PAY
rpc issue_receipt "$STOK" "{\"target_payment_id\":\"$PAY_C\"}"; TOKEN_C=$(val)
rpc finalize_receipt "" "{\"receipt_token\":\"$TOKEN_C\",\"addressee\":\"お客様入力\"}"; NUM_C=$(val)
[ "$CODE" = "200" ] && numbered
print "$PAY_C" "スタッフ入力"; JOB_C=$(val)
take "$JOB_C"
check "お客様の宛名と番号のまま印刷する" "$(ok "$([ "$(jobis addressee お客様入力)$(jobis number "$NUM_C")" = "yy" ] && echo y)")" "$BODY"
finish "$JOB_C" "OK"

echo
echo "=== 会計の取り消し ==="
newpay 500; PAY_D=$PAY
print "$PAY_D"; JOB_D=$(val); [ "$CODE" = "200" ] && numbered
rpc void_payment "$STOK" "{\"payment_id\":\"$PAY_D\"}"
poll
check "取り消した会計は印刷されない" "$(ok "$([ -n "$JOB_D" ] && [ "$BODY" = "null" ] && echo y)")" "$BODY"

echo
echo "=== 結果: PASS=$PASS FAIL=$FAIL ==="
[ "$FAIL" = "0" ]
