import "server-only";
import { serverDb } from "@/lib/supabase/server";

/**
 * ¿La base ya tiene `bar_availability` (migración 057)? El código se despliega antes que la base (R4): sin la función, la barra
 * no ofrece agotar. Con la entrada vacía la función existente responde NOT_AUTHORIZED; una que no existe, PGRST202.
 */
export async function barAvailabilityReady() {
  const db = await serverDb();
  const { error } = await db.rpc("bar_availability", { input: {} });
  return !error || !["PGRST202", "42883"].includes(error.code);
}
