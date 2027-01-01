"use client";

import { useCallback, useEffect, useState } from "react";

import { describePrinter, PRINT_JOB_LABELS, type PrinterStatus } from "@/lib/printer-status";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type JobRow = {
  id: string;
  status: string;
  is_reprint: boolean;
  error: string | null;
  created_at: string;
  receipts: { number: string | null; addressee: string | null };
};

const POLL_MS = 5000;

const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString("ja-JP", {
    timeZone: "Asia/Tokyo",
    dateStyle: "short",
    timeStyle: "medium",
  });

export function PrinterPanel() {
  const [printer, setPrinter] = useState<PrinterStatus | null>(null);
  const [lastSeenAt, setLastSeenAt] = useState<string | null>(null);
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [issuing, setIssuing] = useState(false);
  const [printerUrl, setPrinterUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    const [printerResult, jobsResult] = await Promise.all([
      // token_hash に権限がないので列を明示する
      supabase.from("receipt_printer").select("status_code, last_seen_at").maybeSingle(),
      supabase
        .from("print_jobs")
        .select("id, status, is_reprint, error, created_at, receipts(number, addressee)")
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

    // 一時的な通信エラーで表示を消さず、次の取得を待つ
    if (!printerResult.error) {
      setPrinter(describePrinter(printerResult.data, Date.now()));
      setLastSeenAt(printerResult.data?.last_seen_at ?? null);
    }
    if (!jobsResult.error) setJobs(jobsResult.data);
  }, []);

  useEffect(() => {
    const first = setTimeout(() => void refresh(), 0);
    const timer = setInterval(() => void refresh(), POLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [refresh]);

  async function issue() {
    setIssuing(true);
    setError(null);

    const { data: token, error: rpcError } =
      await getSupabaseBrowserClient().rpc("issue_printer_token");

    setIssuing(false);
    setConfirming(false);
    if (rpcError || !token) {
      setError(rpcError?.message ?? "URL を発行できませんでした");
      return;
    }

    setPrinterUrl(`${window.location.origin}/print/${token}`);
    void refresh();
  }

  return (
    <>
      <section className="flex flex-col gap-1 rounded-xl border border-line bg-surface p-5">
        <h2 className="text-xs text-ink-muted">接続状態</h2>
        <p
          role="status"
          className={`text-lg font-bold ${printer?.needsAttention ? "text-danger" : ""}`}
        >
          {printer?.label ?? "確認中…"}
        </p>
        {lastSeenAt && (
          <p className="text-xs text-ink-muted">最後の応答 {formatDateTime(lastSeenAt)}</p>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
        <h2 className="font-bold">接続用 URL</h2>
        <p className="text-sm text-ink-muted">
          プリンタの設定画面で CloudPRNT を有効にし、サーバ URL に貼り付けます。
          この URL を知っていると領収書の内容を受け取れるため、他の人に見せないでください。
        </p>

        {printerUrl && (
          <label className="flex flex-col gap-1">
            <span className="text-xs text-accent">
              この URL は今しか表示されません。プリンタに設定するまで画面を閉じないでください
            </span>
            {/* クリップボード API は http の実機確認で使えないため、選択してコピーしてもらう */}
            <textarea
              readOnly
              rows={3}
              value={printerUrl}
              onFocus={(event) => event.target.select()}
              className="rounded-lg border border-line bg-raised p-2 font-mono text-xs break-all outline-none focus:border-accent"
            />
          </label>
        )}

        {confirming ? (
          <div className="flex flex-col gap-3 rounded-lg border border-danger p-3">
            <p className="text-sm">
              新しい URL を発行すると、前に発行した URL は使えなくなります。
              既にプリンタを設定している場合は、設定し直すまで印刷できません。
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void issue()}
                disabled={issuing}
                className="rounded-lg border border-danger px-4 py-2 text-sm text-danger disabled:opacity-50"
              >
                {issuing ? "発行中…" : "発行する"}
              </button>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                disabled={issuing}
                className="px-3 py-2 text-sm text-ink-muted"
              >
                やめる
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setConfirming(true);
            }}
            className="self-start rounded-lg bg-accent px-4 py-2 text-sm font-bold text-accent-ink"
          >
            接続用 URL を発行する
          </button>
        )}

        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
        <h2 className="font-bold">最近の印刷</h2>
        {jobs.length === 0 ? (
          <p className="text-sm text-ink-muted">まだ印刷していません</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line text-sm">
            {jobs.map((job) => (
              <li key={job.id} className="flex items-baseline gap-4 py-2">
                <span className="shrink-0 text-xs text-ink-muted tabular-nums">
                  {formatDateTime(job.created_at)}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  No.{job.receipts.number}（{job.receipts.addressee}）
                  {job.is_reprint && <span className="ml-2 text-xs text-ink-muted">再発行</span>}
                </span>
                <span
                  className={`shrink-0 ${
                    job.status === "failed" || job.status === "unknown" ? "text-danger" : ""
                  }`}
                >
                  {PRINT_JOB_LABELS[job.status] ?? job.status}
                  {job.error && <span className="ml-1 text-xs">（{job.error}）</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
