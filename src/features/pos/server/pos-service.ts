import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/supabase/database.generated";
import { POS_RPC, type PosCommand } from "../schemas";

type Db = SupabaseClient<Database>;
type Meta = { requestId: string; ip: string | null };

/**
 * Ejecuta un comando de caja con la sesión de quien llama: la base decide rol, local y montos (RLS + funciones `pos_*`).
 * Un rechazo de PIN vuelve como `{ error: "APPROVAL_INVALID" }` (la base guarda el intento fallido) y se trata como error.
 */
export async function runPosCommand(db: Db, cmd: PosCommand, meta: Meta) {
  const { command, ...input } = cmd;
  const fn = POS_RPC[command] as "pos_board";
  const { data, error } = await db.rpc(fn, { input: { ...input, meta } as unknown as Json });
  if (error) throw new Error(error.message);
  const result = data as Record<string, unknown> | null;
  if (result && typeof result === "object" && typeof result.error === "string") throw new Error(result.error);
  return result;
}
