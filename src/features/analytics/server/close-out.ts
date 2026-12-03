import "server-only";
import { requireVenue } from "@/lib/supabase/guards";
import { venueOrderRows } from "@/features/delivery/server/export";
import { financeReportSchema, slowDrinks } from "../close-out";

/** La exportación admite como mucho 93 días; para períodos más largos no se calcula qué tarda más. */
const EXPORT_DAYS = 93;

/**
 * Cierre del período por noche operativa: la conciliación que ya calcula la base (041) y la estimación de qué tarda más sobre
 * los mismos pedidos del CSV (025). Sin funciones nuevas; ambas exigen administración del local.
 */
export async function getVenueCloseOut(venueId: string, from: string, to: string) {
  const { db } = await requireVenue(venueId, true);
  const { data, error } = await db.rpc("venue_finance_report", { p_venue: venueId, p_from: from, p_to: to });
  if (error) throw new Error(error.message);
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
  const slow = days <= EXPORT_DAYS ? slowDrinks(await venueOrderRows(venueId, from, to)) : null;
  return { report: financeReportSchema.parse(data), slow };
}
