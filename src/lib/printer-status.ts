/** print_receipt() が受付を断るまでの時間（DB 側の「2 分」）と同じ。片方だけ変えないこと。 */
const OFFLINE_AFTER_MS = 2 * 60_000;

export type PrinterStatus = {
  /** 一度もつながっていない。プリンタ導入前と、設定をやり直した直後 */
  connected: boolean;
  /** 印刷を受け付けられる（用紙切れなどの間も受け付け、直ったら印刷される） */
  online: boolean;
  label: string;
  /** スタッフが手を動かさないと印刷されない状態 */
  needsAttention: boolean;
};

export function describePrinter(
  printer: { status_code: string | null; last_seen_at: string | null } | null,
  now: number,
): PrinterStatus {
  if (!printer?.last_seen_at) {
    return { connected: false, online: false, label: "未接続", needsAttention: true };
  }
  if (now - new Date(printer.last_seen_at).getTime() > OFFLINE_AFTER_MS) {
    return {
      connected: true,
      online: false,
      label: "応答なし（電源と Wi-Fi を確認してください）",
      needsAttention: true,
    };
  }

  const code = printer.status_code ?? "";
  const online = { connected: true, online: true };
  if (code.startsWith("211")) {
    return { ...online, label: "使えます（用紙が残りわずか）", needsAttention: false };
  }
  if (code.startsWith("2")) return { ...online, label: "使えます", needsAttention: false };
  if (code.startsWith("410")) return { ...online, label: "用紙切れです", needsAttention: true };
  if (code.startsWith("420")) {
    return { ...online, label: "カバーが開いています", needsAttention: true };
  }
  return { ...online, label: `エラー（${code || "状態不明"}）`, needsAttention: true };
}

export const PRINT_JOB_LABELS: Record<string, string> = {
  queued: "印刷待ち",
  printing: "印刷中",
  printed: "印刷済み",
  failed: "印刷失敗",
  unknown: "結果不明",
};

export function isActiveJob(status: string): boolean {
  return status === "queued" || status === "printing";
}
