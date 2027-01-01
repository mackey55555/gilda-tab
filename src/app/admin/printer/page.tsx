import { requireAdmin } from "@/lib/auth";

import { PrinterPanel } from "./printer-panel";

export default async function PrinterPage() {
  await requireAdmin();

  return (
    <div className="flex max-w-2xl flex-col gap-5">
      <h1 className="text-2xl font-bold">プリンタ</h1>
      <p className="text-sm text-ink-muted">
        カウンターのレシートプリンタ（Star CloudPRNT 対応機）をつなぎます。
        つながると、会計済み一覧の「領収書」から紙の領収書を印刷できるようになります。
      </p>
      <PrinterPanel />
    </div>
  );
}
