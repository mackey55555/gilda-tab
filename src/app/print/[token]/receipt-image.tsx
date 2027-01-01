import { readFile } from "node:fs/promises";
import path from "node:path";

import { ImageResponse } from "next/og";
import sharp from "sharp";

import { formatYen } from "@/lib/format";
import type { PrintJob } from "@/lib/printer";
import { formatReceiptDate, RECEIPT_PURPOSE, splitAddressee } from "@/lib/receipt";

// 80mm 紙の印字幅 72mm を 203dpi で表したドット数。プリンタ側で拡大縮小させないよう等倍で作る
const WIDTH = 576;
// 宛名や住所の折り返しで高さが変わるため、余裕を持って描いてから下の余白を切り落とす
const CANVAS_HEIGHT = 2000;
const BOTTOM_MARGIN = 24;

// Vercel の関数に含めるため next.config.ts の outputFileTracingIncludes にも同じ場所を書いている
const FONT_DIR = path.join(process.cwd(), "src/assets/fonts");

let fontsPromise: Promise<[Buffer, Buffer]> | null = null;

function loadFonts() {
  fontsPromise ??= Promise.all([
    readFile(path.join(FONT_DIR, "BIZUDPGothic-Regular.ttf")),
    readFile(path.join(FONT_DIR, "BIZUDPGothic-Bold.ttf")),
  ]).catch((error) => {
    // 失敗を覚えたままにすると、次の印刷まで巻き添えになる
    fontsPromise = null;
    throw error;
  });
  return fontsPromise;
}

const row = { display: "flex", justifyContent: "space-between" } as const;

/** 記載事項は PDF（r/[token]/receipt-pdf.tsx）と同じ。感熱紙は白黒だけなので濃淡は使わない。 */
function ReceiptPaper({ job }: { job: PrintJob }) {
  const { name, honorific } = splitAddressee(job.addressee);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        padding: "16px 12px 0",
        backgroundColor: "#fff",
        color: "#000",
        fontFamily: "BIZUDPGothic",
        fontSize: 24,
      }}
    >
      <div style={{ display: "flex", justifyContent: "center", fontSize: 48, fontWeight: 700 }}>
        領　収　書
      </div>
      {job.is_reprint && (
        <div style={{ display: "flex", justifyContent: "center", marginTop: 12 }}>
          <div style={{ display: "flex", border: "2px solid #000", padding: "4px 20px", fontWeight: 700 }}>
            再発行
          </div>
        </div>
      )}

      <div style={{ ...row, marginTop: 28 }}>
        <div style={{ display: "flex" }}>{`No. ${job.number}`}</div>
        <div style={{ display: "flex" }}>{formatReceiptDate(job.receipt_date)}</div>
      </div>

      <div
        style={{
          ...row,
          alignItems: "flex-end",
          marginTop: 36,
          paddingBottom: 8,
          borderBottom: "2px solid #000",
        }}
      >
        <div style={{ display: "flex", flex: 1, fontSize: 36, lineHeight: 1.3, wordBreak: "break-all" }}>{name}</div>
        {honorific && <div style={{ display: "flex", marginLeft: 12, fontSize: 30 }}>{honorific}</div>}
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          marginTop: 32,
          padding: "20px 0",
          borderTop: "4px solid #000",
          borderBottom: "4px solid #000",
        }}
      >
        <div style={{ display: "flex", fontSize: 56, fontWeight: 700 }}>{`${formatYen(job.amount)}-`}</div>
        <div style={{ display: "flex", marginLeft: 12 }}>（税込）</div>
      </div>

      <div style={{ display: "flex", marginTop: 28, fontSize: 26 }}>{`但し　${RECEIPT_PURPOSE}`}</div>
      <div style={{ display: "flex", marginTop: 8 }}>上記正に領収いたしました。</div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          marginTop: 28,
          padding: "12px 0",
          borderTop: "1px solid #000",
          borderBottom: "1px solid #000",
        }}
      >
        <div style={row}>
          <div style={{ display: "flex" }}>10%対象</div>
          <div style={{ display: "flex" }}>{formatYen(job.amount)}</div>
        </div>
        <div style={{ ...row, marginTop: 6 }}>
          <div style={{ display: "flex" }}>（内消費税）</div>
          <div style={{ display: "flex" }}>{formatYen(job.tax)}</div>
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", marginTop: 28 }}>
        <div style={{ display: "flex", fontSize: 32, fontWeight: 700 }}>{job.issuer_name}</div>
        <div style={{ display: "flex", marginTop: 8, wordBreak: "break-all" }}>{job.issuer_address}</div>
        <div style={{ display: "flex", marginTop: 4 }}>{`TEL ${job.issuer_phone}`}</div>
        {job.registration_number && (
          <div style={{ display: "flex", marginTop: 4 }}>{`登録番号 ${job.registration_number}`}</div>
        )}
      </div>
    </div>
  );
}

export async function renderReceiptImage(job: PrintJob): Promise<Buffer> {
  const [regular, bold] = await loadFonts();

  const canvas = await new ImageResponse(<ReceiptPaper job={job} />, {
    width: WIDTH,
    height: CANVAS_HEIGHT,
    fonts: [
      { name: "BIZUDPGothic", data: regular, weight: 400, style: "normal" },
      { name: "BIZUDPGothic", data: bold, weight: 700, style: "normal" },
    ],
  }).arrayBuffer();

  // 文字の縁の灰色をプリンタ任せにするとかすれるので、ここで白黒 2 値に決めてしまう
  const { data, info } = await sharp(Buffer.from(canvas))
    .flatten({ background: "#fff" })
    .greyscale()
    .threshold(160)
    .raw()
    .toBuffer({ resolveWithObject: true });

  const lastInk = data.lastIndexOf(0);
  const inkHeight = Math.floor(lastInk / (info.width * info.channels)) + 1;
  const height = Math.min(inkHeight + BOTTOM_MARGIN, info.height);

  return sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } })
    .extract({ left: 0, top: 0, width: info.width, height })
    .png({ palette: true, colours: 2 })
    .toBuffer();
}
