import { requirePlatformPage } from "@/lib/platform/page-guard";
import { PlatformShell } from "@/features/platform/components/platform-shell";
import { InvoiceTools, PlansEditor } from "@/features/platform/components/finance-panels";
import { BILLING_LABELS, PAYMENT_LABELS, PLAN_LABELS, percent, type BillingOverview, type InvoiceRow, type Plan, type TransactionRow } from "@/features/platform/billing-types";
import { formatCrc } from "@/features/platform/types";
import { DataTable, type Column, type Row } from "@/features/platform/components/data-table";
import { ORIGIN_LABELS } from "@/features/platform/admin-types";
import { Notice } from "@/components/ui/primitives";
import Link from "next/link";
import styles from "@/features/platform/components/platform.module.css";

export const dynamic = "force-dynamic";
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const txColumns: Column[] = [
  { key: "order_code", label: "Pedido", hrefKey: "href" },
  { key: "created_at", label: "Fecha", type: "date" },
  { key: "organization", label: "Empresa", filter: true },
  { key: "venue", label: "Local", filter: true },
  { key: "origin", label: "Origen", type: "badge", labels: ORIGIN_LABELS, filter: true },
  { key: "payment_status", label: "Pago", labels: PAYMENT_LABELS, filter: true },
  { key: "captured_minor", label: "Cobrado", type: "money" },
  { key: "refunded_minor", label: "Reembolsado", type: "money" },
  { key: "commission_minor", label: "Comisión", type: "money" },
  { key: "commission_pct", label: "Tasa" },
];
const currentMonth = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Costa_Rica" }).slice(0, 7);

export default async function Page({ searchParams }: { searchParams: Promise<{ desde?: string; hasta?: string; estado?: string; empresa?: string }> }) {
  const sp = await searchParams;
  const { db, email } = await requirePlatformPage("/admin/finanzas");
  const from = sp.desde && DAY.test(sp.desde) ? sp.desde : "";
  const to = sp.hasta && DAY.test(sp.hasta) ? sp.hasta : "";
  const org = sp.empresa && /^[0-9a-f-]{36}$/.test(sp.empresa) ? sp.empresa : "";
  const [overview, plans, invoices, tx] = await Promise.all([
    db.rpc("platform_billing_overview", { input: { from, to } }),
    db.rpc("platform_plans_list"),
    db.rpc("platform_invoices_list", { input: { limit: 100 } }),
    db.rpc("platform_transactions_list", { input: { from, to, status: sp.estado ?? "", organizationId: org, limit: 200 } }),
  ]);
  for (const r of [overview, plans, invoices, tx]) if (r.error) throw new Error(r.error.message);
  const o = overview.data as unknown as BillingOverview;
  const transactions = tx.data as unknown as { total: number; items: TransactionRow[] };
  // Cada cifra enlaza con su desglose: las transacciones filtradas o los pedidos de origen.
  const range = `desde=${o.from}&hasta=${o.to}`;
  const kpis: [string, string, string][] = [
    ["Ventas cobradas", formatCrc(o.sales_minor - o.refunded_minor), `?${range}&estado=captured#transacciones`], ["Reembolsos", formatCrc(o.refunded_minor), `?${range}&estado=refunded#transacciones`],
    ["Comisiones netas", formatCrc(o.commission_minor), `?${range}#transacciones`], ["Ventas pagadas", String(o.paid_orders), `/admin/pedidos?${range}`],
    ["Ingreso recurrente mensual", formatCrc(o.mrr_minor), "#planes"], ["Facturado", formatCrc(o.invoiced_minor), "#facturas"],
    ["Cobrado", formatCrc(o.collected_minor), "#facturas"], ["Por cobrar", formatCrc(o.outstanding_minor), "#facturas"],
  ];
  const txRows: Row[] = transactions.items.map((t) => ({
    id: t.payment_id, order_code: `#${t.order_code}`, href: t.order_id ? `/admin/pedidos/${t.order_id}` : null, created_at: t.created_at, organization: t.organization ?? "Sin empresa",
    venue: t.venue, origin: t.origin ?? "simulado", payment_status: t.payment_status, captured_minor: t.captured_minor, refunded_minor: t.refunded_minor,
    commission_minor: t.commission_minor, commission_pct: percent(t.commission_bps),
  }));
  const real = transactions.items.filter((t) => t.origin === "real").length;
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
        {org && <input type="hidden" name="empresa" value={org} />}
        <button className="btn secondary" type="submit">Aplicar</button>
        {org && <Link className="btn quiet" href={`/admin/finanzas?desde=${from}&hasta=${to}`}>Todas las empresas</Link>}
      </form>
      <Notice tone={real > 0 ? "warning" : "neutral"} title="Operaciones reales, simuladas y por conciliar">
        {real > 0 ? `Hay ${real} transacciones reales en la lista: revise la conciliación.` : "Todas las transacciones de este entorno son simuladas (proveedor de prueba). No hay operaciones reales ni pendientes de conciliar con un proveedor."}{" "}
        La conciliación por local (pedidos frente a pagos) está en el panel de cada negocio.
      </Notice>
      <div className={styles.kpis}>{kpis.map(([k, v, href]) => <div key={k} className={styles.kpi}>{href.startsWith("/") ? <Link href={href}><strong>{v}</strong><span>{k}</span></Link> : <a href={href}><strong>{v}</strong><span>{k}</span></a>}</div>)}</div>

      <h2 id="planes">Planes y comisiones</h2>
      <PlansEditor plans={plans.data as unknown as Plan[]} />
      <p className={styles.muted}>Empresas por plan: {o.orgs_by_plan.map((x) => `${PLAN_LABELS[x.plan] ?? x.plan} ${x.orgs}`).join(" · ") || "—"} · Por estado de cobro: {o.orgs_by_billing.map((x) => `${BILLING_LABELS[x.status] ?? x.status} ${x.orgs}`).join(" · ") || "—"}</p>

      <h2>Empresas con más ventas</h2>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead><tr><th>Empresa</th><th className={styles.num}>Ventas</th><th className={styles.num}>Comisión</th><th className={styles.num}>Pedidos</th></tr></thead>
          <tbody>
            {o.top_orgs.length === 0 && <tr><td colSpan={4} className={styles.muted}>Sin ventas cobradas en el periodo.</td></tr>}
            {o.top_orgs.map((t) => <tr key={t.org_id}><td><Link href={`/admin/finanzas?${range}&empresa=${t.org_id}#transacciones`}>{t.name}</Link></td><td className={styles.num}>{formatCrc(t.sales_minor)}</td><td className={styles.num}>{formatCrc(t.commission_minor)}</td><td className={styles.num}>{t.orders}</td></tr>)}
          </tbody>
        </table>
      </div>

      <h2>Ventas por día</h2>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead><tr><th>Día</th><th className={styles.num}>Ventas</th><th className={styles.num}>Comisión</th><th className={styles.num}>Pedidos</th></tr></thead>
          <tbody>
            {o.by_day.length === 0 && <tr><td colSpan={4} className={styles.muted}>Sin ventas cobradas en el periodo.</td></tr>}
            {o.by_day.map((d) => <tr key={d.day}><td><Link href={`/admin/finanzas?desde=${d.day}&hasta=${d.day}#transacciones`}>{d.day}</Link></td><td className={styles.num}>{formatCrc(d.sales_minor)}</td><td className={styles.num}>{formatCrc(d.commission_minor)}</td><td className={styles.num}>{d.orders}</td></tr>)}
          </tbody>
        </table>
      </div>

      <h2 id="facturas">Facturas</h2>
      <InvoiceTools invoices={(invoices.data as unknown as { items: InvoiceRow[] }).items} defaultPeriod={currentMonth()} />

      <h2 id="transacciones">Transacciones ({transactions.total})</h2>
      {transactions.total > transactions.items.length && <p className={styles.muted}>Se muestran las {transactions.items.length} más recientes. Acote el periodo o la empresa para ver el resto.</p>}
      <DataTable id="tx" columns={txColumns} rows={txRows} exportName="transacciones" empty="Sin transacciones con esos filtros." />
    </PlatformShell>
  );
}
