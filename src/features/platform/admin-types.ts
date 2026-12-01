/** Respuestas de la migración 045 (Mega Admin 2.0). Las produce la base; la interfaz solo las lee. */
export type Channel = "mesa" | "retiro" | "anticipado";
export type Origin = "simulado" | "real" | "sin_pago";
export type OrderRow = {
  id: string; code: string; status: string; created_at: string; total_minor: number; redeemed_minor: number; channel: Channel; spot: string | null;
  scheduled_for: string | null; venue_id: string; venue: string; organization_id: string | null; organization: string | null; customer_id: string;
  payment_status: string | null; origin: Origin; captured_minor: number; refunded_minor: number;
};
export type OrderList = { from: string; to: string; total: number; sum_total_minor: number; items: OrderRow[] };
export type OrderDetail = {
  order: { id: string; public_code: string; status: string; total_minor: number; redeemed_minor: number; created_at: string; queued_at: string | null; preparing_at: string | null; ready_at: string | null; delivered_at: string | null; deadline: string; business_date: string; fulfillment: string; spot_label: string | null; scheduled_for: string | null; customer_id: string; channel: Channel };
  venue: { id: string; name: string; slug: string; organization_id: string | null; organization: string | null } | null;
  customer: { id: string; email: string | null; name: string | null; username: string | null } | null;
  items: { name: string; unit_minor: number; quantity: number; line_minor: number; product_id: string }[];
  events: { at: string; type: string; from: string | null; to: string | null; actor_id: string | null }[];
  payment: {
    id: string; provider: string; origin: Origin; status: string; authorized_minor: number; captured_minor: number; refunded_minor: number;
    operations: { type: string; status: string; amount_minor: number; at: string }[];
    commission: { bps: number; minor: number; refunded_minor: number | null } | null;
  } | null;
};
export type CustomerDetail = {
  account: { id: string; email: string | null; verified: boolean };
  profile: { full_name: string; username: string; phone_masked: string | null; onboarded_at?: string; favorite_drink?: string | null } | null;
  orders: { count: number; delivered: number; total_minor: number; first_at: string | null; last_at: string | null };
  venues: { venue: string; orders: number }[];
  xp: number | null;
  coins: number | null;
  memberships: { organization: string; role: string; status: string }[];
};
export type VersionRow = {
  id: number; at: string; entity: string; label: string; entity_id: string; op: "insert" | "update" | "delete"; changed: string[]; title: string;
  actor_email: string | null; reason: string | null; restored_from: number | null; organization_id: string | null; venue_id: string | null;
};
export type VersionDetail = {
  id: number; at: string; entity: string; label: string; entity_id: string; op: VersionRow["op"]; title: string;
  old_row: Record<string, unknown> | null; new_row: Record<string, unknown> | null; current_row: Record<string, unknown> | null;
  changed: string[]; actor_email: string | null; reason: string | null; restored_from: number | null; organization_id: string | null;
  restorable: boolean; frozen: string[]; prev_id: number | null; next_id: number | null;
};
export type TrashRow = { id: number; at: string; entity: string; label: string; entity_id: string; title: string; actor_email: string | null; reason: string | null; restorable: boolean };
export type DraftRow = { key: string; title: string | null; updated_at: string };

export const CHANNEL_LABELS: Record<Channel, string> = { mesa: "Mesa", retiro: "Retiro en barra", anticipado: "Anticipado" };
export const ORIGIN_LABELS: Record<Origin, string> = { simulado: "Simulado", real: "Real", sin_pago: "Sin pago" };
export const OP_LABELS: Record<VersionRow["op"], string> = { insert: "Alta", update: "Cambio", delete: "Eliminación" };
export const ORDER_STATUS_LABELS: Record<string, string> = {
  pending_authorization: "Confirmando", queued: "En cola", preparing: "Preparando", ready: "Listo", delivered: "Entregado", canceled: "Cancelado", expired: "Vencido", uncollected: "No recogido",
};
export const ORDER_STATUS_TONES: Record<string, "ok" | "warn" | "bad"> = { delivered: "ok", ready: "ok", canceled: "bad", expired: "bad", uncollected: "warn", pending_authorization: "warn" };
/** Lo que sale de una fecha `<input type=date>` válida, o vacío. */
export const day = (v: string | undefined) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
