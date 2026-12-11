import { redirect } from "next/navigation";
import { staffHome } from "@/features/team/server/staff-home";
import { Button, TextField } from "@/components/ui/primitives";
import { formatNumber } from "@/lib/format";
import { loadPanel } from "@/lib/platform/panel-session";
import { PanelShell } from "@/features/platform/components/panel-shell";
import { CsvButton } from "@/features/platform/components/csv-button";
import { INVOICE_LABELS, ISSUE_INFO, PLAN_LABELS, percent, type CompanyBilling, type FinanceReport } from "@/features/platform/billing-types";
import { formatCrc } from "@/features/platform/types";
import styles from "@/features/platform/components/platform.module.css";

export const dynamic = "force-dynamic";
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED = ["owner", "admin", "ops_manager", "analyst", "venue_manager"];

export default async function Page({ searchParams }: { searchParams: Promise<{ empresa?: string; local?: string; desde?: string; hasta?: string }> }) {
  const sp = await searchParams;
  const { db, orgs, org, venue } = await loadPanel("/panel/ventas", sp);
  // Personal de un local sin empresa: no hay nada que mostrar acá, va a su espacio en vez de una pantalla en blanco.
  if (!org) redirect(await staffHome(undefined, "admin"));
  if (!ALLOWED.includes(org.role))
    return <PanelShell active="ventas" orgs={orgs} org={org} venueId={venue?.id}><h1 className="title-dot">Ventas y finanzas</h1><p>Su rol no incluye los reportes financieros.</p></PanelShell>;
  const from = sp.desde && DAY.test(sp.desde) ? sp.desde : "";
  const to = sp.hasta && DAY.test(sp.hasta) ? sp.hasta : "";
  const [report, billing] = await Promise.all([
    db.rpc("org_finance_report", { input: { organizationId: org.organization_id, venueId: venue?.id ?? "", from, to } }),
    ["owner", "admin"].includes(org.role) ? db.rpc("org_billing_get", { p_org: org.organization_id }) : Promise.resolve(null),
  ]);
  if (report.error) throw new Error(report.error.message);
  const r = report.data as unknown as FinanceReport;
  const b = billing && !billing.error ? (billing.data as unknown as CompanyBilling) : null;
  const kpis: [string, string][] = [
    ["Ventas netas", formatCrc(r.net_minor)], ["Cobrado", formatCrc(r.captured_minor)], ["Reembolsado", formatCrc(r.refunded_minor)], ["Pedidos entregados", String(r.delivered_orders)],
    ["Ticket promedio", formatCrc(r.average_ticket_minor)], ["Pedidos no entregados", String(r.canceled_orders)], ["Puntos canjeados (valor)", formatCrc(r.redeemed_minor)],
    ["Comisión de Onza", formatCrc(r.commission_minor)],
  ];
  return (
    <PanelShell active="ventas" orgs={orgs} org={org} venueId={venue?.id}>
      <h1 className="title-dot">Ventas y finanzas{venue ? ` · ${venue.name}` : ""}</h1>
      <p className={styles.muted}>Periodo {r.from} a {r.to}. Cada día va de las 06:00 a las 06:00 (hora de Costa Rica). Los importes salen de pagos simulados mientras los pagos reales estén desactivados.</p>
      <form className={styles.filters} method="get" role="search">
        <input type="hidden" name="empresa" value={org.organization_id} />
        {venue && <input type="hidden" name="local" value={venue.id} />}
        <TextField label="Desde" type="date" name="desde" defaultValue={from || r.from} />
        <TextField label="Hasta" type="date" name="hasta" defaultValue={to || r.to} />
        <Button variant="secondary" type="submit">Aplicar</Button>
      </form>
      <div className={styles.kpis}>{kpis.map(([k, v]) => <div key={k} className={styles.kpi}><strong>{v}</strong><span>{k}</span></div>)}</div>

      <h2>Conciliación {r.discrepancies > 0 ? `· ${r.discrepancies} por revisar` : "· todo cuadra"}</h2>
      {r.issues.length === 0 ? <p className={styles.muted}>Cada pedido entregado tiene su cobro y cada cobro su entrega en este periodo.</p> : (
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead><tr><th>Día</th><th>Pedido</th>{!venue && <th>Local</th>}<th>Qué pasó</th><th className={styles.num}>Total</th><th className={styles.num}>Cobrado</th><th>Qué hacer</th></tr></thead>
            <tbody>
              {r.issues.map((i) => (
                <tr key={`${i.kind}-${i.order_code}`}>
                  <td>{i.day}</td><td>#{i.order_code}</td>{!venue && <td>{i.venue}</td>}<td>{ISSUE_INFO[i.kind].label}</td>
                  <td className={styles.num}>{formatCrc(i.total_minor)}</td><td className={styles.num}>{formatCrc(i.captured_minor)}</td><td className={styles.muted}>{ISSUE_INFO[i.kind].hint}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2>Cierre por día</h2>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead><tr><th>Día</th><th className={styles.num}>Pedidos</th><th className={styles.num}>Entregados</th><th className={styles.num}>Cobrado</th><th className={styles.num}>Reembolsado</th><th className={styles.num}>Neto</th><th className={styles.num}>Comisión</th></tr></thead>
          <tbody>
            {r.by_day.length === 0 && <tr><td colSpan={7} className={styles.muted}>Sin pedidos en el periodo.</td></tr>}
            {r.by_day.map((d) => <tr key={d.day}><td>{d.day}</td><td className={styles.num}>{d.orders}</td><td className={styles.num}>{d.delivered}</td><td className={styles.num}>{formatCrc(d.captured_minor)}</td><td className={styles.num}>{formatCrc(d.refunded_minor)}</td><td className={styles.num}>{formatCrc(d.net_minor)}</td><td className={styles.num}>{formatCrc(d.commission_minor)}</td></tr>)}
          </tbody>
        </table>
      </div>
      <div className={styles.actions}>
        <CsvButton label="Descargar cierre por día (CSV)" filename={`cierre-${r.from}-${r.to}.csv`} header={["día", "pedidos", "entregados", "cobrado", "reembolsado", "neto", "comisión"]}
          rows={r.by_day.map((d) => [d.day, d.orders, d.delivered, Math.round(d.captured_minor / 100), Math.round(d.refunded_minor / 100), Math.round(d.net_minor / 100), Math.round(d.commission_minor / 100)])} />
        <CsvButton label="Descargar discrepancias (CSV)" filename={`discrepancias-${r.from}-${r.to}.csv`} header={["día", "pedido", "local", "qué pasó", "total", "cobrado"]}
          rows={r.issues.map((i) => [i.day, i.order_code, i.venue, ISSUE_INFO[i.kind].label, Math.round(i.total_minor / 100), Math.round(i.captured_minor / 100)])} />
      </div>

      {r.by_venue.length > 1 && (
        <>
          <h2>Por local</h2>
          <div className={styles.scroll}>
            <table className={styles.table}>
              <thead><tr><th>Local</th><th className={styles.num}>Pedidos</th><th className={styles.num}>Neto</th><th className={styles.num}>Comisión</th></tr></thead>
              <tbody>{r.by_venue.map((v) => <tr key={v.venue_id}><td>{v.venue}</td><td className={styles.num}>{v.orders}</td><td className={styles.num}>{formatCrc(v.net_minor)}</td><td className={styles.num}>{formatCrc(v.commission_minor)}</td></tr>)}</tbody>
            </table>
          </div>
        </>
      )}

      <h2>Productos más vendidos</h2>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead><tr><th>Producto</th><th className={styles.num}>Unidades</th><th className={styles.num}>Ventas</th></tr></thead>
          <tbody>
            {r.products.length === 0 && <tr><td colSpan={3} className={styles.muted}>Sin ventas entregadas en el periodo.</td></tr>}
            {r.products.map((p) => <tr key={p.name}><td>{p.name}</td><td className={styles.num}>{p.units}</td><td className={styles.num}>{formatCrc(p.total_minor)}</td></tr>)}
          </tbody>
        </table>
      </div>

      <h2>Puntos y recompensas</h2>
      <p>Otorgados {formatNumber(r.loyalty.earned)} · canjeados {formatNumber(r.loyalty.redeemed)} · revertidos {formatNumber(r.loyalty.reversed)} · vencidos {formatNumber(r.loyalty.expired)}.</p>

      {b && (
        <>
          <h2>Plan y comisión de Onza</h2>
          <p>Plan {PLAN_LABELS[b.plan]} · comisión {percent(b.commission_bps)} por venta cobrada · cuota {formatCrc(b.subscription_minor)} al mes. Este mes: {b.month.orders} ventas por {formatCrc(b.month.sales_minor)} y {formatCrc(b.month.commission_minor)} de comisión.</p>
          <div className={styles.scroll}>
            <table className={styles.table}>
              <thead><tr><th>Mes</th><th className={styles.num}>Cuota</th><th className={styles.num}>Comisión</th><th className={styles.num}>Total</th><th>Estado</th></tr></thead>
              <tbody>
                {b.invoices.length === 0 && <tr><td colSpan={5} className={styles.muted}>Todavía no tiene facturas.</td></tr>}
                {b.invoices.map((i) => <tr key={i.period}><td>{i.period.slice(0, 7)}</td><td className={styles.num}>{formatCrc(i.subscription_minor)}</td><td className={styles.num}>{formatCrc(i.commission_minor)}</td><td className={styles.num}>{formatCrc(i.total_minor)}</td><td>{INVOICE_LABELS[i.status]}</td></tr>)}
              </tbody>
            </table>
          </div>
        </>
      )}
    </PanelShell>
  );
}
