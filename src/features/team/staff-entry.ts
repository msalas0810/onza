/**
 * Reglas puras de la entrada del equipo. Una «barra de trabajo» es un local donde la persona tiene el permiso de Empleado
 * (`bartender`) o de Administrador (`admin`). La membresía `onza` quedó inerte desde la 048 y no es un lugar de trabajo.
 */
export type MembershipRow = { venue_id: string; role: string };

export const workingBars = <T extends MembershipRow>(rows: readonly T[] | null | undefined): T[] =>
  (rows ?? []).filter((row) => row.role === "bartender" || row.role === "admin");

export type StaffEntryIntent = "bar" | "admin";

/**
 * Destino al entrar sin un destino explícito. Por la puerta de la barra (`bar`) quien tiene un solo local va directo a su barra,
 * aunque también administre. Por la puerta de administración (`admin`) un administrador con un solo local va a Administración.
 * Con varios locales, o ninguno, se pasa por el selector (que explica el caso sin acceso).
 */
export function staffEntryTarget(rows: readonly MembershipRow[] | null | undefined, intent: StaffEntryIntent = "bar"): string {
  const bars = workingBars(rows);
  if (bars.length !== 1) return "/equipo/locales";
  const [only] = bars;
  return intent === "admin" && only.role === "admin" ? `/admin/${only.venue_id}` : `/staff/${only.venue_id}`;
}
