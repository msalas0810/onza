import "server-only";
import { serverDb } from "@/lib/supabase/server";
import { safeNext } from "@/lib/access-policy";
import { staffEntryTarget, type StaffEntryIntent } from "../staff-entry";

/**
 * A dónde va una persona del equipo con sesión: cambio de clave pendiente, el destino pedido (si es del área del equipo),
 * su único local de trabajo (por la puerta de la barra siempre la Barra; con `intent: "admin"` un Administrador va a Administración), o la lista de locales
 * cuando son varios (o ninguno, donde se explica que el acceso está pendiente).
 */
export async function staffHome(next?: string, intent: StaffEntryIntent = "bar") {
  const db = await serverDb();
  const { data: account } = await db.rpc("current_account");
  if ((account as { mustChangePassword?: boolean } | null)?.mustChangePassword)
    return "/equipo/clave";
  const destination = safeNext(next, "");
  if (/^\/(staff|admin)\/[0-9a-f-]{36}/.test(destination)) return destination;
  const { data: memberships } = await db
    .from("memberships")
    .select("venue_id,role");
  return staffEntryTarget(memberships, intent);
}
