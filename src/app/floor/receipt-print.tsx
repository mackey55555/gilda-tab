"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { taxBreakdown } from "@/lib/format";
import { describePrinter, isActiveJob, type PrinterStatus } from "@/lib/printer-status";
import { ADDRESSEE_MAX, splitAddressee } from "@/lib/receipt";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Props = {
  paymentId: string;
  receiptId: string;
  total: number;
  /** 確定済みの宛名。null ならまだ確定していない */
  addressee: string | null;
  onFinalized: (number: string, addressee: string) => void;
};

type Job = { status: string; error: string | null; slow: boolean };

const POLL_MS = 3000;
/** プリンタは数秒おきに取りに来るので、これだけ待って動かなければ何かが起きている */
const SLOW_AFTER_MS = 30_000;
/** 税抜がこの額以上の紙の領収書には収入印紙が要る（電子の領収書には要らない） */
const STAMP_DUTY_NET = 50_000;

/**
 * カウンターのプリンタで紙の領収書を出す。
 * プリンタが一度もつながっていない間は何も出さない（導入前の画面を変えないため）。
 */
export function ReceiptPrint({ paymentId, receiptId, total, addressee, onFinalized }: Props) {
  const [printer, setPrinter] = useState<PrinterStatus | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [printedBefore, setPrintedBefore] = useState(false);
  const [name, setName] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const finalized = addressee !== null;
  // 定期取得を張り直さずに、最新の値で判定するため
  const latest = useRef({ finalized, onFinalized });
  useEffect(() => {
    latest.current = { finalized, onFinalized };
  });

  const refresh = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    const [printerResult, jobResult, receiptResult] = await Promise.all([
      // token_hash に権限がないので列を明示する
      supabase.from("receipt_printer").select("status_code, last_seen_at").maybeSingle(),
      supabase
        .from("print_jobs")
        .select("status, error, created_at")
        .eq("receipt_id", receiptId)
        .order("created_at", { ascending: false }),
      supabase.from("receipts").select("number, addressee").eq("id", receiptId).maybeSingle(),
    ]);

    // 一時的な通信エラーで表示を消さず、次の取得を待つ
    const now = Date.now();
    if (!printerResult.error) setPrinter(describePrinter(printerResult.data, now));
    if (!jobResult.error) {
      const row = jobResult.data.at(0);
      setJob(
        row
          ? {
              status: row.status,
              error: row.error,
              slow: now - new Date(row.created_at).getTime() > SLOW_AFTER_MS,
            }
          : null,
      );
      // 紙面に「再発行」が付く条件（print_receipt() の is_reprint）と同じ
      setPrintedBefore(
        jobResult.data.some(({ status }) => status === "printed" || status === "unknown"),
      );
    }

    // お客様が QR から先に確定した場合も、宛名の入力欄を引っ込める
    const receipt = receiptResult.data;
    if (!latest.current.finalized && receipt?.number && receipt.addressee !== null) {
      latest.current.onFinalized(receipt.number, receipt.addressee);
    }
  }, [receiptId]);

  useEffect(() => {
    const first = setTimeout(() => void refresh(), 0);
    const timer = setInterval(() => void refresh(), POLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [refresh]);

  if (!printer?.connected) return null;

  async function print() {
    setSubmitting(true);
    setError(null);

    const supabase = getSupabaseBrowserClient();
    const { error: rpcError } = await supabase.rpc("print_receipt", {
      target_payment_id: paymentId,
      addressee: name.trim(),
    });
    // 受付直後に前回の結果が残って見えないよう、取り直してからボタンを戻す
    await refresh();

    setSubmitting(false);
    setConfirming(false);
    if (rpcError) setError(rpcError.message);
  }

  const active = job !== null && isActiveJob(job.status);
  const { name: shownName, honorific } = splitAddressee(addressee ?? (name.trim() || "上様"));
  const needsStamp = taxBreakdown(total).net >= STAMP_DUTY_NET;

  return (
    <section className="flex w-full max-w-sm flex-col gap-3 rounded-xl border border-line p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="shrink-0 text-sm font-bold">紙で渡す</h2>
        <p className={`text-right text-xs ${printer.needsAttention ? "text-danger" : "text-ink-muted"}`}>
          プリンタ: {printer.label}
        </p>
      </div>

      {needsStamp && (
        <p className="rounded-lg border border-accent px-3 py-2 text-xs text-accent">
          税抜5万円以上のため、紙で渡す場合は収入印紙が必要です（QR の電子領収書なら不要）
        </p>
      )}

      {job && <JobNote job={job} printer={printer} />}

      {active ? null : confirming ? (
        <>
          <p className="text-sm break-all">
            宛名「{shownName}
            {honorific && ` ${honorific}`}」で印刷します。
            <br />
            <span className="text-ink-muted">印刷すると宛名は変更できません。</span>
          </p>
          <div className="flex gap-2">
            <PrintButton onClick={() => void print()} disabled={submitting || !printer.online}>
              {submitting ? "送信中…" : "印刷する"}
            </PrintButton>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              disabled={submitting}
              className="min-h-tap rounded-xl border border-line px-5 text-sm text-ink-muted"
            >
              戻る
            </button>
          </div>
        </>
      ) : finalized ? (
        <PrintButton onClick={() => void print()} disabled={submitting || !printer.online}>
          {submitting ? "送信中…" : printedBefore ? "もう1枚印刷する（再発行）" : "印刷する"}
        </PrintButton>
      ) : (
        <>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm">宛名</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={ADDRESSEE_MAX}
              placeholder="空欄なら「上様」"
              autoComplete="off"
              className="min-h-tap rounded-xl border border-line bg-raised px-3 text-base outline-none focus:border-accent"
            />
          </label>
          <PrintButton
            onClick={() => {
              setError(null);
              setConfirming(true);
            }}
            disabled={!printer.online}
          >
            この宛名で印刷する
          </PrintButton>
        </>
      )}

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  );
}

function JobNote({ job, printer }: { job: Job; printer: PrinterStatus }) {
  if (isActiveJob(job.status)) {
    return (
      <p role="status" className="text-sm">
        {job.status === "printing" ? "印刷中…" : "印刷待ち…"}
        {(job.slow || printer.needsAttention) && (
          <span className="mt-1 block text-xs text-danger">
            まだ印刷が終わっていません。プリンタを確認してください
          </span>
        )}
      </p>
    );
  }
  if (job.status === "printed") {
    return (
      <p role="status" className="text-sm text-accent">
        印刷しました
      </p>
    );
  }
  if (job.status === "unknown") {
    return (
      <p role="status" className="text-sm text-danger">
        印刷できたか確認できませんでした。紙が出ているか見てください
      </p>
    );
  }
  return (
    <p role="status" className="text-sm text-danger">
      印刷できませんでした{job.error && `（${job.error}）`}
    </p>
  );
}

function PrintButton({
  onClick,
  disabled,
  children,
}: {
  onClick: () => void;
  disabled: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="min-h-tap flex-1 rounded-xl bg-accent px-4 text-sm font-bold text-accent-ink disabled:opacity-50"
    >
      {children}
    </button>
  );
}
