import { finishPrintJob, pollPrinter, PrinterAuthError, takePrintJob } from "@/lib/printer";

import { renderReceiptImage } from "./receipt-image";

/**
 * レシートプリンタ（Star CloudPRNT）の問い合わせ先。
 *
 *   POST   … 数秒おきの問い合わせ。印刷待ちがあれば jobReady を返す
 *   GET    … 印刷する画像の受け取り
 *   DELETE … 印刷結果の報告
 *
 * メソッドとパラメータ名は CloudPRNT の仕様で決まっている。
 */
type Context = { params: Promise<{ token: string }> };

const MEDIA_TYPE = "image/png";
const NO_STORE = { "Cache-Control": "no-store" };

function empty(status: number): Response {
  return new Response(null, { status, headers: NO_STORE });
}

/** 認証の失敗は 401、それ以外は 500。500 ならプリンタは次の問い合わせからやり直す。 */
async function guard(context: Context, handle: (token: string) => Promise<Response>) {
  const { token } = await context.params;
  // 形式が違うものは DB に問い合わせるまでもない
  if (!/^[0-9a-f]{64}$/.test(token)) return empty(401);

  try {
    return await handle(token);
  } catch (error) {
    if (error instanceof PrinterAuthError) return empty(401);
    console.error("[print]", error);
    return empty(500);
  }
}

/** statusCode は "200%20OK" のように URL エンコードされて届く。 */
async function readStatus(request: Request): Promise<string> {
  const body: unknown = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null || !("statusCode" in body)) return "";

  const raw = String(body.statusCode);
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** ジョブの id は問い合わせの応答で jobToken として渡し、token で返ってくる。 */
function readJobId(request: Request): string | null {
  const id = new URL(request.url).searchParams.get("token");
  return id && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) ? id : null;
}

export async function POST(request: Request, context: Context) {
  return guard(context, async (token) => {
    const jobId = await pollPrinter(token, await readStatus(request));

    return Response.json(
      jobId ? { jobReady: true, mediaTypes: [MEDIA_TYPE], jobToken: jobId } : { jobReady: false },
      { headers: NO_STORE },
    );
  });
}

export async function GET(request: Request, context: Context) {
  return guard(context, async (token) => {
    const type = new URL(request.url).searchParams.get("type");
    if (type && type !== MEDIA_TYPE) return empty(415);

    const jobId = readJobId(request);
    const job = jobId && (await takePrintJob(token, jobId));
    if (!job) return empty(404);

    let image: Buffer;
    try {
      image = await renderReceiptImage(job);
    } catch (error) {
      // 紙は出ていないと分かっているので、時間切れの「不明」を待たずに失敗とする
      await finishPrintJob(token, jobId, "画像を作れませんでした");
      throw error;
    }

    return new Response(new Uint8Array(image), {
      headers: {
        ...NO_STORE,
        "Content-Type": MEDIA_TYPE,
        "X-Star-Cut": "partial; feed=true",
        // 画像は作る時点で白黒 2 値にしてある
        "X-Star-ImageDitherPattern": "none",
      },
    });
  });
}

export async function DELETE(request: Request, context: Context) {
  return guard(context, async (token) => {
    const jobId = readJobId(request);
    const code = new URL(request.url).searchParams.get("code") ?? "";
    if (jobId) await finishPrintJob(token, jobId, code);
    // 応答が 200 でないと報告が繰り返されるため、対象がなくても 200 を返す
    return empty(200);
  });
}
