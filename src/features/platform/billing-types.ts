/** Formas de las respuestas de rentabilidad (migración 040). Los importes van en unidades menores (1/100 de colón). */
export type Plan = { code: "free" | "standard" | "premium"; name: string; monthly_minor: number; commission_bps: number; active: boolean; orgs: number };
export type BillingOverview = {
  from: string; to: string; sales_minor: number; refunded_minor: number; commission_minor: number; paid_orders: number; mrr_minor: number;
  invoiced_minor: number; collected_minor: number; outstanding_minor: number;
  orgs_by_plan: { plan: string; orgs: number }[]; orgs_by_billing: { status: string; orgs: number }[];
  top_orgs: { org_id: string; name: string; sales_minor: number; commission_minor: number; orders: number }[];
  by_day: { day: string; sales_minor: number; commission_minor: number; orders: number }[];
};
export type InvoiceRow = {
  id: string; organization_id: string; name: string; period: string; subscription_minor: number; commission_minor: number; sales_minor: number;
  orders_count: number; total_minor: number; status: "draft" | "issued" | "paid" | "void"; issued_at: string | null; paid_at: string | null; notes: string | null;
};
export type TransactionRow = {
  payment_id: string; order_code: string; created_at: string; venue: string; organization: string | null; order_status: string; payment_status: string;
  authorized_minor: number; captured_minor: number; refunded_minor: number; commission_bps: number | null; commission_minor: number | null;
  /** Desde la migración 045: enlace al pedido de origen y origen del cobro. */
  order_id?: string; organization_id?: string | null; venue_id?: string; provider?: string; origin?: "simulado" | "real";
};
export type OrgBilling = {
  organization_id: string; name: string; plan: Plan["code"]; status: "trial" | "active" | "past_due" | "canceled"; trial_ends_at: string | null; notes: string | null;
  commission_bps_override: number | null; subscription_minor_override: number | null; effective_commission_bps: number; effective_subscription_minor: number;
  month: { sales_minor: number; commission_minor: number; orders: number };
  invoices: Pick<InvoiceRow, "id" | "period" | "subscription_minor" | "commission_minor" | "total_minor" | "status" | "issued_at" | "paid_at">[];
};
export const PLAN_LABELS: Record<string, string> = { free: "Gratis", standard: "Estándar", premium: "Premium" };
export const BILLING_LABELS: Record<string, string> = { trial: "En prueba", active: "Activa", past_due: "Con atraso", canceled: "Cancelada" };
export const INVOICE_LABELS: Record<string, string> = { draft: "Borrador", issued: "Emitida", paid: "Pagada", void: "Anulada" };
export const PAYMENT_LABELS: Record<string, string> = { authorized: "Autorizado", captured: "Cobrado", refunded: "Reembolsado", voided: "Anulado", unknown: "Por confirmar", pending: "Pendiente" };
export const percent = (bps: number | null | undefined) => (bps == null ? "—" : `${(bps / 100).toLocaleString("es-CR", { maximumFractionDigits: 2 })} %`);

/** Informe financiero del negocio y conciliación (migración 041). */
export type FinanceIssueKind = "entregado_sin_cobro" | "cobrado_sin_entrega" | "cobro_por_confirmar" | "monto_distinto";
export type FinanceReport = {
  from: string; to: string; orders: number; delivered_orders: number; canceled_orders: number; captured_minor: number; refunded_minor: number; net_minor: number;
  commission_minor: number; redeemed_minor: number; average_ticket_minor: number; discrepancies: number; role?: string;
  issues: { kind: FinanceIssueKind; order_code: string; order_status: string; payment_status: string; total_minor: number; captured_minor: number; refunded_minor: number; day: string; venue: string }[];
  by_day: { day: string; orders: number; delivered: number; captured_minor: number; refunded_minor: number; net_minor: number; commission_minor: number }[];
  by_venue: { venue_id: string; venue: string; orders: number; net_minor: number; commission_minor: number }[];
  products: { name: string; units: number; total_minor: number }[];
  loyalty: { earned: number; redeemed: number; reversed: number; expired: number };
};
export const ISSUE_INFO: Record<FinanceIssueKind, { label: string; hint: string }> = {
  entregado_sin_cobro: { label: "Entregado sin cobro", hint: "El pedido se entregó pero el pago no figura cobrado. Confirme el cobro con el proveedor." },
  cobrado_sin_entrega: { label: "Cobrado sin entrega", hint: "Se cobró un pedido que no se entregó. Revise si corresponde un reembolso." },
  cobro_por_confirmar: { label: "Cobro por confirmar", hint: "El proveedor no confirmó el cobro. Consulte el estado; no cobre de nuevo." },
  monto_distinto: { label: "Monto distinto", hint: "Lo cobrado no coincide con el total menos los puntos canjeados." },
};

/** Estado de cuenta que ve la empresa (propietario y administrador): solo lectura. */
export type CompanyBilling = {
  plan: Plan["code"]; status: OrgBilling["status"]; trial_ends_at: string | null; commission_bps: number; subscription_minor: number;
  month: { sales_minor: number; commission_minor: number; orders: number };
  invoices: { period: string; subscription_minor: number; commission_minor: number; total_minor: number; status: InvoiceRow["status"]; issued_at: string | null; paid_at: string | null }[];
};
