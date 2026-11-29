import { requirePlatformPage } from "@/lib/platform/page-guard";
import { PlatformShell } from "@/features/platform/components/platform-shell";
import { InvoiceTools, PlansEditor } from "@/features/platform/components/finance-panels";
import { BILLING_LABELS, PAYMENT_LABELS, PLAN_LABELS, percent, type BillingOverview, type InvoiceRow, type Plan, type TransactionRow } from "@/features/platform/billing-types";
import { formatCrc, formatDate } from "@/features/platform/types";
import styles from "@/features/platform/components/platform.module.css";

export const dynamic = "force-dynamic";
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const currentMonth = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Costa_Rica" }).slice(0, 7);

export default async function Page({ searchParams }: { searchParams: Promise<{ desde?: string; hasta?: string; estado?: string }> }) {
  const sp = await searchParams;
  const { db, email } = await requirePlatformPage("/admin/finanzas");
  const from = sp.desde && DAY.test(sp.desde) ? sp.desde : "";
  const to = sp.hasta && DAY.test(sp.hasta) ? sp.hasta : "";
  const [overview, plans, invoices, tx] = await Promise.all([
    db.rpc("platform_billing_overview", { input: { from, to } }),
    db.rpc("platform_plans_list"),
    db.rpc("platform_invoices_list", { input: { limit: 100 } }),
    db.rpc("platform_transactions_list", { input: { from, to, status: sp.estado ?? "", limit: 100 } }),
  ]);
  for (const r of [overview, plans, invoices, tx]) if (r.error) throw new Error(r.error.message);
  const o = overview.data as unknown as BillingOverview;
  const transactions = tx.data as unknown as { total: number; items: TransactionRow[] };
  const kpis: [string, string][] = [
    ["Ventas cobradas", formatCrc(o.sales_minor - o.refunded_minor)], ["Reembolsos", formatCrc(o.refunded_minor)], ["Comisiones netas", formatCrc(o.commission_minor)],
    ["Ventas pagadas", String(o.paid_orders)], ["Ingreso recurrente mensual", formatCrc(o.mrr_minor)], ["Facturado", formatCrc(o.invoiced_minor)],
    ["Cobrado", formatCrc(o.collected_minor)], ["Por cobrar", formatCrc(o.outstanding_minor)],
  ];
  return (
    <PlatformShell active="finanzas" email={email}>
      <h1>Finanzas</h1>
      <p className={styles.muted}>Comisiones por venta, planes, facturas y transacciones de todas las empresas. Periodo: {o.from} a {o.to}. Los importes vienen de pagos simulados mientras los pagos reales estén desactivados.</p>
      <form className={styles.filters} method="get" role="search">
        <label className="field"><span>Desde</span><input type="date" name="desde" defaultValue={from || o.from} /></label>
        <label className="field"><span>Hasta</span><input type="date" name="hasta" defaultValue={to || o.to} /></label>
        <label className="field"><span>Estado del pago</span>
          <select name="estado" defaultValue={sp.estado ?? ""}><option value="">Todos</option>{Object.entries(PAYMENT_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </label>
        <button className="btn secondary" type="submit">Aplicar</button>
      </form>
      <div className={styles.kpis}>{kpis.map(([k, v]) => <div key={k} className={styles.kpi}><strong>{v}</strong><span>{k}</span></div>)}</div>

      <h2>Planes y comisiones</h2>
      <PlansEditor plans={plans.data as unknown as Plan[]} />
      <p className={styles.muted}>Empresas por plan: {o.orgs_by_plan.map((x) => `${PLAN_LABELS[x.plan] ?? x.plan} ${x.orgs}`).join(" · ") || "—"} · Por estado de cobro: {o.orgs_by_billing.map((x) => `${BILLING_LABELS[x.status] ?? x.status} ${x.orgs}`).join(" · ") || "—"}</p>

      <h2>Empresas con más ventas</h2>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead><tr><th>Empresa</th><th className={styles.num}>Ventas</th><th className={styles.num}>Comisión</th><th className={styles.num}>Pedidos</th></tr></thead>
          <tbody>
            {o.top_orgs.length === 0 && <tr><td colSpan={4} className={styles.muted}>Sin ventas cobradas en el periodo.</td></tr>}
            {o.top_orgs.map((t) => <tr key={t.org_id}><td>{t.name}</td><td className={styles.num}>{formatCrc(t.sales_minor)}</td><td className={styles.num}>{formatCrc(t.commission_minor)}</td><td className={styles.num}>{t.orders}</td></tr>)}
          </tbody>
        </table>
      </div>

      <h2>Ventas por día</h2>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead><tr><th>Día</th><th className={styles.num}>Ventas</th><th className={styles.num}>Comisión</th><th className={styles.num}>Pedidos</th></tr></thead>
          <tbody>
            {o.by_day.length === 0 && <tr><td colSpan={4} className={styles.muted}>Sin ventas cobradas en el periodo.</td></tr>}
            {o.by_day.map((d) => <tr key={d.day}><td>{d.day}</td><td className={styles.num}>{formatCrc(d.sales_minor)}</td><td className={styles.num}>{formatCrc(d.commission_minor)}</td><td className={styles.num}>{d.orders}</td></tr>)}
          </tbody>
        </table>
      </div>

      <h2>Facturas</h2>
      <InvoiceTools invoices={(invoices.data as unknown as { items: InvoiceRow[] }).items} defaultPeriod={currentMonth()} />

      <h2>Transacciones ({transactions.total})</h2>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead><tr><th>Pedido</th><th>Fecha</th><th>Empresa · local</th><th>Pago</th><th className={styles.num}>Cobrado</th><th className={styles.num}>Reembolsado</th><th className={styles.num}>Comisión</th></tr></thead>
          <tbody>
            {transactions.items.length === 0 && <tr><td colSpan={7} className={styles.muted}>Sin transacciones con esos filtros.</td></tr>}
            {transactions.items.map((t) => (
              <tr key={t.payment_id}>
                <td>#{t.order_code}</td><td>{formatDate(t.created_at)}</td><td>{t.organization ?? "Sin empresa"} · {t.venue}</td><td>{PAYMENT_LABELS[t.payment_status] ?? t.payment_status}</td>
                <td className={styles.num}>{formatCrc(t.captured_minor)}</td><td className={styles.num}>{formatCrc(t.refunded_minor)}</td><td className={styles.num}>{t.commission_minor == null ? "—" : `${formatCrc(t.commission_minor)} (${percent(t.commission_bps)})`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </PlatformShell>
  );
}
