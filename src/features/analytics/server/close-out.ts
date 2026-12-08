import "server-only";
import { requireVenue } from "@/lib/supabase/guards";
import { venueOrderRows } from "@/features/delivery/server/export";
import { financeReportSchema, slowDrinks, type CloseOrder } from "../close-out";

/** La exportación admite como mucho 93 días; para períodos más largos no se calcula qué tarda más. */
const EXPORT_DAYS = 93;
/** Pedidos que viajan a la pantalla para explicar cada cifra; el CSV trae todos. */
export const CLOSE_ORDERS_LIMIT = 400;

/**
 * Cierre del período por noche operativa: la conciliación que ya calcula la base (041) y la estimación de qué tarda más sobre
 * los mismos pedidos del CSV (025). Sin funciones nuevas; ambas exigen administración del local.
 */
export async function getVenueCloseOut(
  venueId: string,
  from: string,
  to: string,
) {
  const { db } = await requireVenue(venueId, true);
  const { data, error } = await db.rpc("venue_finance_report", {
    p_venue: venueId,
    p_from: from,
    p_to: to,
  });
  if (error) throw new Error(error.message);
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
  const rows =
    days <= EXPORT_DAYS ? await venueOrderRows(venueId, from, to) : null;
  const slow = rows ? slowDrinks(rows) : null;
  // Más recientes primero: en la noche en curso, lo último que pasó es lo que se busca.
  const orders: CloseOrder[] | null = rows
    ? rows
        .slice()
        .reverse()
        .slice(0, CLOSE_ORDERS_LIMIT)
        .map((r) => ({
          code: r.public_code,
          status: r.status,
          night: r.business_date,
          created_at: r.created_at,
          delivered_at: r.delivered_at,
          total_minor: r.total_minor,
          captured_minor: r.captured_minor,
          refunded_minor: r.refunded_minor,
          items: r.items,
        }))
    : null;
  return {
    report: financeReportSchema.parse(data),
    slow,
    orders,
    ordersTruncated: rows ? rows.length > CLOSE_ORDERS_LIMIT : false,
  };
}
