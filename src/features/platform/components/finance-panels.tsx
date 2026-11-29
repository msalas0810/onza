"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Notice, TextField } from "@/components/ui/primitives";
import { usePlatformApi } from "./platform-api";
import { ConfirmAction } from "./common";
import { BILLING_LABELS, INVOICE_LABELS, PLAN_LABELS, type InvoiceRow, type OrgBilling, type Plan } from "../billing-types";
import styles from "./platform.module.css";

const colones = (minor: number) => String(Math.round(minor / 100));
/** «1,5» o «1.5» → puntos base (150); null si no es un porcentaje entre 0 y 30. */
const toBps = (text: string) => {
  const n = Number(text.trim().replace(",", "."));
  return text.trim() !== "" && Number.isFinite(n) && n >= 0 && n <= 30 ? Math.round(n * 100) : null;
};
const toMinor = (text: string) => (/^\d{1,9}$/.test(text.trim()) ? Number(text.trim()) * 100 : null);

/** Planes: cuota mensual y comisión por venta. Los cambios aplican a pagos futuros y a las próximas facturas. */
export function PlansEditor({ plans }: { plans: Plan[] }) {
  const api = usePlatformApi();
  const router = useRouter();
  const [draft, setDraft] = useState(() => Object.fromEntries(plans.map((p) => [p.code, { fee: colones(p.monthly_minor), pct: String(p.commission_bps / 100) }])));
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  async function save(p: Plan) {
    const d = draft[p.code];
    const monthlyMinor = toMinor(d.fee);
    const commissionBps = toBps(d.pct);
    if (monthlyMinor === null || commissionBps === null) return setMsg({ tone: "danger", text: "La cuota es un número entero de colones y la comisión un porcentaje entre 0 y 30." });
    setBusy(p.code);
    setMsg(null);
    const r = await api.command({ command: "plan_save", code: p.code, monthlyMinor, commissionBps });
    setBusy(null);
    if (r.ok) { setMsg({ tone: "success", text: `Plan ${PLAN_LABELS[p.code]} guardado.` }); router.refresh(); } else setMsg({ tone: "danger", text: r.message });
  }
  return (
    <div className={styles.stack}>
      {msg && <div aria-live="polite"><Notice tone={msg.tone === "success" ? "success" : "danger"} title={msg.tone === "success" ? "Listo" : "No se pudo"}>{msg.text}</Notice></div>}
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead><tr><th>Plan</th><th>Empresas</th><th>Cuota mensual (₡)</th><th>Comisión por venta (%)</th><th /></tr></thead>
          <tbody>
            {plans.map((p) => (
              <tr key={p.code}>
                <td>{PLAN_LABELS[p.code] ?? p.name}</td><td>{p.orgs}</td>
                <td><input className={styles.cellInput} aria-label={`Cuota mensual del plan ${p.name}`} inputMode="numeric" value={draft[p.code].fee} onChange={(e) => setDraft({ ...draft, [p.code]: { ...draft[p.code], fee: e.target.value } })} /></td>
                <td><input className={styles.cellInput} aria-label={`Comisión del plan ${p.name}`} inputMode="decimal" value={draft[p.code].pct} onChange={(e) => setDraft({ ...draft, [p.code]: { ...draft[p.code], pct: e.target.value } })} /></td>
                <td><Button type="button" loading={busy === p.code} onClick={() => save(p)}>Guardar</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Generar las facturas de un mes y cambiar su estado. Solo estados internos: no cobra tarjetas ni emite comprobantes fiscales. */
export function InvoiceTools({ invoices, defaultPeriod }: { invoices: InvoiceRow[]; defaultPeriod: string }) {
  const api = usePlatformApi();
  const router = useRouter();
  const [period, setPeriod] = useState(defaultPeriod);
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function generate() {
    setBusy(true);
    setMsg(null);
    const r = await api.command<{ created: number; updated: number; kept: number; skipped: number }>({ command: "invoices_generate", period });
    setBusy(false);
    if (r.ok) { setMsg({ tone: "success", text: `Facturas de ${period}: ${r.result.created} nuevas, ${r.result.updated} actualizadas, ${r.result.kept} ya emitidas o pagadas, ${r.result.skipped} sin importe.` }); router.refresh(); } else setMsg({ tone: "danger", text: r.message });
  }
  const act = (id: string, action: "issue" | "pay" | "void") => async () => {
    const r = await api.command({ command: "invoice_status", id, action });
    if (r.ok) router.refresh();
    return r.ok ? null : r.message;
  };
  return (
    <div className={styles.stack}>
      {msg && <div aria-live="polite"><Notice tone={msg.tone === "success" ? "success" : "danger"} title={msg.tone === "success" ? "Listo" : "No se pudo"}>{msg.text}</Notice></div>}
      <div className={styles.filters}>
        <TextField label="Mes a facturar (AAAA-MM)" value={period} onChange={(e) => setPeriod(e.target.value)} placeholder="2026-11" maxLength={7} />
        <Button type="button" loading={busy} disabled={!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)} onClick={generate}>Generar facturas del mes</Button>
      </div>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead><tr><th>Mes</th><th>Empresa</th><th className={styles.num}>Cuota</th><th className={styles.num}>Comisión</th><th className={styles.num}>Total</th><th>Estado</th><th /></tr></thead>
          <tbody>
            {invoices.length === 0 && <tr><td colSpan={7} className={styles.muted}>Todavía no hay facturas. Genere las de un mes.</td></tr>}
            {invoices.map((i) => (
              <tr key={i.id}>
                <td>{i.period.slice(0, 7)}</td><td>{i.name}</td>
                <td className={styles.num}>{money(i.subscription_minor)}</td><td className={styles.num}>{money(i.commission_minor)}</td><td className={styles.num}>{money(i.total_minor)}</td>
                <td>{INVOICE_LABELS[i.status]}</td>
                <td className={styles.actions}>
                  {i.status === "draft" && <ConfirmAction label="Emitir" title="Emitir la factura" description={`Se emite la factura de ${i.name} (${i.period.slice(0, 7)}). Luego ya no se recalcula.`} onConfirm={act(i.id, "issue")} />}
                  {i.status === "issued" && <ConfirmAction label="Marcar pagada" title="Marcar como pagada" description="Registra que la empresa pagó esta factura. No mueve dinero." onConfirm={act(i.id, "pay")} />}
                  {(i.status === "draft" || i.status === "issued") && <ConfirmAction label="Anular" title="Anular la factura" danger description="La factura queda anulada y no cuenta en los ingresos." onConfirm={act(i.id, "void")} />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
const money = (minor: number) => `₡${Math.round(minor / 100).toLocaleString("es-CR")}`;

/** Plan, tarifas propias y estado de cobro de una empresa. Dejar una tarifa en blanco usa la del plan. */
export function OrgBillingEditor({ billing }: { billing: OrgBilling }) {
  const api = usePlatformApi();
  const router = useRouter();
  const [v, setV] = useState({
    plan: billing.plan, status: billing.status,
    pct: billing.commission_bps_override == null ? "" : String(billing.commission_bps_override / 100),
    fee: billing.subscription_minor_override == null ? "" : colones(billing.subscription_minor_override),
    trial: billing.trial_ends_at ? billing.trial_ends_at.slice(0, 10) : "", notes: billing.notes ?? "",
  });
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function save() {
    const commissionBps = v.pct.trim() === "" ? null : toBps(v.pct);
    const subscriptionMinor = v.fee.trim() === "" ? null : toMinor(v.fee);
    if ((v.pct.trim() !== "" && commissionBps === null) || (v.fee.trim() !== "" && subscriptionMinor === null)) return setMsg({ tone: "danger", text: "La comisión es un porcentaje entre 0 y 30 y la cuota un número entero de colones." });
    setBusy(true);
    setMsg(null);
    const r = await api.command({ command: "org_billing", organizationId: billing.organization_id, plan: v.plan, status: v.status, commissionBps, subscriptionMinor, trialEndsAt: v.trial ? new Date(`${v.trial}T23:59:59-06:00`).toISOString() : null, notes: v.notes.trim() || null });
    setBusy(false);
    if (r.ok) { setMsg({ tone: "success", text: "Facturación de la empresa guardada." }); router.refresh(); } else setMsg({ tone: "danger", text: r.message });
  }
  return (
    <div className={styles.stack}>
      {msg && <div aria-live="polite"><Notice tone={msg.tone === "success" ? "success" : "danger"} title={msg.tone === "success" ? "Listo" : "No se pudo"}>{msg.text}</Notice></div>}
      <p className={styles.muted}>
        Vigente: {PLAN_LABELS[billing.plan]} · cuota {money(billing.effective_subscription_minor)} al mes · comisión {(billing.effective_commission_bps / 100).toLocaleString("es-CR")} %. Este mes: {billing.month.orders} ventas por {money(billing.month.sales_minor)} y {money(billing.month.commission_minor)} de comisión.
      </p>
      <div className={styles.form}>
        <label className="field"><span>Plan</span><select value={v.plan} onChange={(e) => setV({ ...v, plan: e.target.value as typeof v.plan })}>{Object.entries(PLAN_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label className="field"><span>Estado de cobro</span><select value={v.status} onChange={(e) => setV({ ...v, status: e.target.value as typeof v.status })}>{Object.entries(BILLING_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <TextField label="Comisión propia (%)" hint="En blanco: usa la del plan." inputMode="decimal" value={v.pct} onChange={(e) => setV({ ...v, pct: e.target.value })} />
        <TextField label="Cuota propia (₡ al mes)" hint="En blanco: usa la del plan." inputMode="numeric" value={v.fee} onChange={(e) => setV({ ...v, fee: e.target.value })} />
        <TextField label="Fin de la prueba" type="date" value={v.trial} onChange={(e) => setV({ ...v, trial: e.target.value })} />
        <TextField label="Notas internas" value={v.notes} maxLength={500} onChange={(e) => setV({ ...v, notes: e.target.value })} />
      </div>
      <div><Button type="button" loading={busy} onClick={save}>Guardar facturación</Button></div>
      <h3>Facturas</h3>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead><tr><th>Mes</th><th className={styles.num}>Cuota</th><th className={styles.num}>Comisión</th><th className={styles.num}>Total</th><th>Estado</th></tr></thead>
          <tbody>
            {billing.invoices.length === 0 && <tr><td colSpan={5} className={styles.muted}>Sin facturas.</td></tr>}
            {billing.invoices.map((i) => <tr key={i.id}><td>{i.period.slice(0, 7)}</td><td className={styles.num}>{money(i.subscription_minor)}</td><td className={styles.num}>{money(i.commission_minor)}</td><td className={styles.num}>{money(i.total_minor)}</td><td>{INVOICE_LABELS[i.status]}</td></tr>)}
          </tbody>
        </table>
      </div>
    </div>
  );
}
