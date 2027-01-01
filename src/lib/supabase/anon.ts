import { createClient } from "@supabase/supabase-js";

import type { Database } from "../database.types";
import { supabasePublicEnv } from "./env";

/**
 * Cookie を扱わない素のクライアント。ログインしていない相手（お客様・プリンタ）の入口で使う。
 * 権限は anon で、トークンを引数に取る RPC だけを呼べる。
 */
export function createAnonClient() {
  const { url, publishableKey } = supabasePublicEnv();
  return createClient<Database>(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
