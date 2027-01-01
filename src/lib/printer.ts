import type { Database } from "./database.types";
import { createAnonClient } from "./supabase/anon";

type TakenJobRow = Database["public"]["Functions"]["printer_take_job"]["Returns"][number];

/** 紙面に載せる内容。登録番号のない店舗では null になるが、型生成は非 null にするため上書きする。 */
export type PrintJob = Omit<TakenJobRow, "registration_number"> & {
  registration_number: string | null;
};

/** トークンが違う・作り直されたとき。再試行しても直らないので、ほかの失敗と区別する。 */
export class PrinterAuthError extends Error {}

function toError(error: { code: string; message: string }): Error {
  // assert_printer_token() が投げる invalid_authorization_specification
  if (error.code === "28000") return new PrinterAuthError(error.message);
  return new Error(`印刷の処理に失敗しました: ${error.message}`);
}

/** プリンタの状態を記録し、次に印刷するジョブの id を返す。なければ null。 */
export async function pollPrinter(token: string, status: string): Promise<string | null> {
  const { data, error } = await createAnonClient().rpc("printer_poll", {
    printer_token: token,
    printer_status: status,
  });
  if (error) throw toError(error);
  return data;
}

/** ジョブを印刷中にして内容を返す。取り消し済み・時間切れなら null。 */
export async function takePrintJob(token: string, jobId: string): Promise<PrintJob | null> {
  const { data, error } = await createAnonClient().rpc("printer_take_job", {
    printer_token: token,
    job_id: jobId,
  });
  if (error) throw toError(error);
  return (data?.[0] as PrintJob | undefined) ?? null;
}

export async function finishPrintJob(token: string, jobId: string, code: string): Promise<void> {
  const { error } = await createAnonClient().rpc("printer_finish_job", {
    printer_token: token,
    job_id: jobId,
    result_code: code,
  });
  if (error) throw toError(error);
}
