"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Notice, SelectField, TextField, Toggle } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/sheet";
import { formatCrc, formatDate, formatDateTimeSeconds } from "@/lib/format";
import { posCommand } from "../client";
import { parseColones } from "../money";
import { METHOD_LABEL, type PosBoard, type TenderMethod } from "../types";
import styles from "@/features/platform/components/platform.module.css";

export type SessionRow = { id: string; terminal: string; status: string; businessDate: string; openedAt: string; closedAt: string | null; openingFloatMinor: number; expectedCashMinor: number; countedCashMinor: number | null; differenceMinor: number | null; closeNote: string | null };
export type SalesReport = {
  from: string; to: string; checksPaid: number; checksOpen: number; checksVoided: number; grossMinor: number; discountsMinor: number; compsMinor: number;
  netSalesMinor: number; taxIncludedMinor: number; serviceMinor: number; tipsMinor: number; refundsMinor: number; averageTicketMinor: number;
  voidedLines: number; voidedLinesMinor: number; byMethod: Record<string, { count: number; amountMinor: number; tipMinor: number }>;
  byHour: { hour: number; checks: number; totalMinor: number }[]; byProduct: { productId: string; name: string; quantity: number; netMinor: number }[];
  byEmployee: { userId: string; name: string | null; checks: number; totalMinor: number; tipMinor: number }[]; digitalChannel: { orders: number; totalMinor: number };
};
export type AuditRow = { id: string; at: string; action: string; actorEmail: string | null; details: Record<string, unknown> };

export const MODULES: { id: string; label: string; ready: boolean }[] = [
  { id: "pos", label: "Caja (Onza POS)", ready: true },
  { id: "tables", label: "Mesas y cuentas abiertas", ready: true },
  { id: "kds", label: "Pantalla de cocina y barra (KDS)", ready: true },
  { id: "inventory", label: "Inventario", ready: true },
  { id: "devices", label: "Dispositivos", ready: true },
  { id: "recipes", label: "Recetas y costeo", ready: false },
  { id: "purchasing", label: "Compras y proveedores", ready: false },
  { id: "invoicing", label: "Facturación electrónica (comprobantes y consecutivos; sin envío a Hacienda)", ready: true },
  { id: "connect", label: "Onza Connect (POS externo)", ready: false },
  { id: "events", label: "Eventos y entradas", ready: false },
  { id: "offline", label: "Operación sin conexión (cola local de efectivo y cuentas)", ready: true },
];
const ACTION_LABEL: Record<string, string> = {
  "pos.line_void": "Anulación de producto", "pos.line_comp": "Cortesía", "pos.line_uncomp": "Cortesía retirada", "pos.check_discount": "Descuento",
  "pos.check_void": "Cuenta anulada", "pos.refund": "Devolución", "pos.tender_void": "Cobro anulado", "pos.cash_out": "Retiro de efectivo",
  "pos.cash_in": "Ingreso de efectivo", "pos.session_open": "Apertura de turno", "pos.session_close": "Cierre de turno", "pos.check_pay": "Cobro",
  "pos.check_open": "Cuenta abierta", "pos.check_service": "Servicio", "pos.check_move_lines": "Productos movidos", "pos.check_merge": "Cuentas unidas",
  "pos.check_transfer": "Transferencia", "pos.terminal_save": "Terminal", "pos.settings_save": "Ajustes de caja",
  "pos.modifier_group_save": "Modificadores", "pos.modifier_group_archive": "Modificadores archivados", "pos.product_modifiers": "Modificadores del producto",
  "pos.product_codes": "Códigos del producto", "pos.category_station": "Estación de categoría",
};
// Señales para revisar (no acusaciones): acciones que en prevención de pérdidas se miran de cerca.
const WATCH = new Set(["pos.line_void", "pos.line_comp", "pos.check_discount", "pos.check_void", "pos.refund", "pos.tender_void", "pos.cash_out"]);

/** Gestión de la caja del local para gerencia. Cada cambio pasa por la base (rol y local) y queda auditado. */
export type RetiredTerminal = { id: string; name: string; kind: string };
export type PosAdminView = "hoy" | "ajustes" | "revisar";
const KINDS: [string, string][] = [["register", "Caja"], ["handheld", "Comandera móvil"], ["kds", "Pantalla de cocina/barra"], ["printer", "Impresora térmica"], ["drawer", "Gaveta"], ["scanner", "Lector de códigos"], ["payment_terminal", "Datáfono externo"], ["scale", "Balanza"], ["display", "Pantalla de cliente"], ["sensor", "Sensor"]];
const KIND_LABEL = Object.fromEntries(KINDS);

export function PosAdmin({ view, board, sessions, report, audit, retired, canManage }: { view: PosAdminView; board: PosBoard; sessions: SessionRow[]; report: SalesReport | null; audit: AuditRow[]; retired: RetiredTerminal[]; canManage: boolean }) {
  const router = useRouter();
  const v = board.venue.id;
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState("register");
  const s = board.settings;
  const [tax, setTax] = useState(String(s.tax_rate_bp / 100));
  const [svc, setSvc] = useState(String(s.service_rate_bp / 100));
  const [disc, setDisc] = useState(String(s.discount_without_approval_bp / 100));
  const [cashOut, setCashOut] = useState(String(s.cash_out_without_approval_minor / 100));
  const [tol, setTol] = useState(String(s.close_difference_tolerance_minor / 100));
  const [footer, setFooter] = useState(s.receipt_footer);
  const saved = { tax: String(s.tax_rate_bp / 100), svc: String(s.service_rate_bp / 100), disc: String(s.discount_without_approval_bp / 100), cashOut: String(s.cash_out_without_approval_minor / 100), tol: String(s.close_difference_tolerance_minor / 100), footer: s.receipt_footer };
  const dirty = tax !== saved.tax || svc !== saved.svc || disc !== saved.disc || cashOut !== saved.cashOut || tol !== saved.tol || footer !== saved.footer;
  function discard() { setTax(saved.tax); setSvc(saved.svc); setDisc(saved.disc); setCashOut(saved.cashOut); setTol(saved.tol); setFooter(saved.footer); setMsg(null); }
  const [editing, setEditing] = useState<PosBoard["terminals"][number] | null>(null);
  const [editName, setEditName] = useState("");
  const [editKind, setEditKind] = useState("register");

  async function run(body: Record<string, unknown>, ok: string) {
    setBusy(true);
    setMsg(null);
    const r = await posCommand(body);
    setBusy(false);
    setMsg(r.ok ? { tone: "success", text: ok } : { tone: "danger", text: r.message });
    if (r.ok) router.refresh();
  }
  const pct = (t: string) => (/^\d{1,3}(\.\d{1,2})?$/.test(t.trim()) ? Math.round(Number(t) * 100) : null);
  const watch = audit.filter((a) => WATCH.has(a.action));

  return (
    <div className={styles.stack}>
      {msg && <div aria-live="polite"><Notice tone={msg.tone} title={msg.tone === "success" ? "Listo" : "No se pudo"}>{msg.text}</Notice></div>}

      {view === "ajustes" && (<>
      <h2>Módulos del local</h2>
      <p className={styles.muted}>Se activan por local. Los marcados «en preparación» todavía no están disponibles: activarlos no habilita nada.</p>
      <div className={styles.stack}>
        {MODULES.map((m) => (
          <Toggle key={m.id} label={`${m.label}${m.ready ? "" : " · en preparación"}`} checked={!!board.modules[m.id]} disabled={!canManage || busy || !m.ready}
            onChange={(enabled) => run({ command: "module_set", venueId: v, module: m.id, enabled }, `${m.label}: ${enabled ? "activado" : "desactivado"}.`)} />
        ))}
      </div>

      <h2>Ajustes de caja</h2>
      <div className={styles.cards}>
        <TextField label="IVA por defecto (%)" inputMode="decimal" value={tax} disabled={!canManage} onChange={(e) => setTax(e.target.value)} hint="Precios con IVA incluido" />
        <TextField label="Servicio en mesas y cuentas (%)" inputMode="decimal" value={svc} disabled={!canManage} onChange={(e) => setSvc(e.target.value)} />
        <TextField label="Descuento sin autorización (hasta %)" inputMode="decimal" value={disc} disabled={!canManage} onChange={(e) => setDisc(e.target.value)} />
        <TextField label="Retiro sin autorización (hasta ₡)" inputMode="decimal" value={cashOut} disabled={!canManage} onChange={(e) => setCashOut(e.target.value)} />
        <TextField label="Tolerancia de arqueo (₡)" inputMode="decimal" value={tol} disabled={!canManage} onChange={(e) => setTol(e.target.value)} />
        <TextField label="Pie del recibo" value={footer} maxLength={300} disabled={!canManage} onChange={(e) => setFooter(e.target.value)} />
      </div>
      {canManage && (
        <div className="row wrap" role="group" aria-label="Guardar ajustes">
          <Button loading={busy} disabled={!dirty} onClick={() => {
            const values = { taxRateBp: pct(tax), serviceRateBp: pct(svc), discountWithoutApprovalBp: pct(disc), cashOutWithoutApprovalMinor: parseColones(cashOut), closeDifferenceToleranceMinor: parseColones(tol) };
            if (Object.values(values).some((x) => x === null)) return setMsg({ tone: "danger", text: "Revise los porcentajes y montos." });
            return run({ command: "settings_save", venueId: v, ...values, receiptFooter: footer }, "Ajustes guardados.");
          }}>Guardar ajustes</Button>
          <Button variant="secondary" disabled={!dirty || busy} onClick={discard}>Descartar cambios</Button>
          <span className={styles.muted} role="status">{dirty ? "Hay cambios sin guardar." : "Sin cambios pendientes."}</span>
        </div>
      )}

      <h2>Terminales y dispositivos</h2>
      <p className={styles.muted}>«Teórica»: compatible por especificación. «Simulada»: probada contra un simulador. «Verificada»: probada con el equipo físico.</p>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead><tr><th>Nombre</th><th>Tipo</th><th>Compatibilidad</th><th>Último contacto</th><th>Turno</th>{canManage && <th />}</tr></thead>
          <tbody>
            {board.terminals.map((t) => (
              <tr key={t.id}>
                <td>{t.name}</td><td>{KIND_LABEL[t.kind] ?? t.kind}</td>
                <td>{canManage ? (
                  <select aria-label={`Compatibilidad de ${t.name}`} value={t.verification} onChange={(e) => run({ command: "terminal_save", venueId: v, id: t.id, verification: e.target.value }, "Terminal actualizada.")}>
                    <option value="theoretical">Teórica</option><option value="simulated">Simulada</option><option value="verified">Verificada</option>
                  </select>) : t.verification}</td>
                <td>{t.lastSeenAt ? formatDate(t.lastSeenAt) : "—"}</td>
                <td>{t.session ? `Abierto desde ${formatDate(t.session.openedAt)}` : "Cerrado"}</td>
                {canManage && <td><Button size="sm" variant="secondary" onClick={() => { setEditing(t); setEditName(t.name); setEditKind(t.kind); }}>Editar</Button></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canManage && (
        <div className={styles.copy}>
          <TextField label="Nueva terminal" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Caja 1, Barra VIP…" />
          <SelectField label="Tipo" value={kind} onChange={(e) => setKind(e.target.value)}>
            {KINDS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </SelectField>
          <Button loading={busy} disabled={!name.trim()} onClick={() => run({ command: "terminal_save", venueId: v, name: name.trim(), kind }, "Terminal creada.").then(() => setName(""))}>Crear</Button>
        </div>
      )}
      {canManage && retired.length > 0 && (
        <>
          <h3>Terminales retiradas</h3>
          <p className={styles.muted}>Salen del uso diario, pero su historial se conserva. Restaure una para volver a usarla.</p>
          <ul>
            {retired.map((t) => (
              <li key={t.id}>{t.name} · {KIND_LABEL[t.kind] ?? t.kind}{" "}
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => run({ command: "terminal_save", venueId: v, id: t.id, status: "active" }, `«${t.name}» restaurada.`)}>Restaurar</Button>
              </li>
            ))}
          </ul>
        </>
      )}

      </>)}

      {view === "hoy" && (<>
      <h2>Turnos recientes</h2>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead><tr><th>Caja</th><th>Jornada</th><th>Apertura</th><th>Cierre</th><th>Fondo</th><th>Esperado</th><th>Contado</th><th>Diferencia</th><th>Nota</th></tr></thead>
          <tbody>
            {sessions.map((x) => (
              <tr key={x.id}>
                <td>{x.terminal}</td><td>{x.businessDate}</td><td>{formatDate(x.openedAt)}</td><td>{x.closedAt ? formatDate(x.closedAt) : "Abierto"}</td>
                <td>{formatCrc(x.openingFloatMinor)}</td><td>{formatCrc(x.expectedCashMinor)}</td><td>{x.countedCashMinor === null ? "—" : formatCrc(x.countedCashMinor)}</td>
                <td>{x.differenceMinor === null ? "—" : formatCrc(x.differenceMinor)}</td><td>{x.closeNote ?? ""}</td>
              </tr>
            ))}
            {sessions.length === 0 && <tr><td colSpan={9}>Todavía no hay turnos.</td></tr>}
          </tbody>
        </table>
      </div>

      {report && (
        <>
          <h2>Ventas de caja · {report.from === report.to ? report.from : `${report.from} a ${report.to}`}</h2>
          <div className={styles.cards}>
            <div className={styles.card}><span className={styles.muted}>Ventas netas (con IVA, sin servicio)</span><strong>{formatCrc(report.netSalesMinor)}</strong></div>
            <div className={styles.card}><span className={styles.muted}>IVA incluido</span><strong>{formatCrc(report.taxIncludedMinor)}</strong></div>
            <div className={styles.card}><span className={styles.muted}>Servicio</span><strong>{formatCrc(report.serviceMinor)}</strong></div>
            <div className={styles.card}><span className={styles.muted}>Propinas (del personal)</span><strong>{formatCrc(report.tipsMinor)}</strong></div>
            <div className={styles.card}><span className={styles.muted}>Descuentos y cortesías</span><strong>{formatCrc(report.discountsMinor)}</strong></div>
            <div className={styles.card}><span className={styles.muted}>Devoluciones</span><strong>{formatCrc(report.refundsMinor)}</strong></div>
            <div className={styles.card}><span className={styles.muted}>Cuentas cobradas · ticket promedio</span><strong>{report.checksPaid} · {formatCrc(report.averageTicketMinor)}</strong></div>
            <div className={styles.card}><span className={styles.muted}>Canal digital (pedidos entregados)</span><strong>{report.digitalChannel.orders} · {formatCrc(report.digitalChannel.totalMinor)}</strong></div>
          </div>
          <h3>Por medio de pago</h3>
          <ul>{Object.entries(report.byMethod).map(([m, x]) => <li key={m}>{METHOD_LABEL[m as TenderMethod] ?? m}: {x.count} · {formatCrc(x.amountMinor)}{x.tipMinor ? ` (+ propina ${formatCrc(x.tipMinor)})` : ""}</li>)}</ul>
          <h3>Productos más vendidos</h3>
          <ul>{report.byProduct.slice(0, 10).map((p) => <li key={p.productId}>{p.name}: {p.quantity} · {formatCrc(p.netMinor)}</li>)}</ul>
          <h3>Por persona</h3>
          <ul>{report.byEmployee.map((e) => <li key={e.userId}>{e.name ?? "Equipo"}: {e.checks} cuentas · {formatCrc(e.totalMinor)} · propinas {formatCrc(e.tipMinor)}</li>)}</ul>
          <p className={styles.muted}>Anulaciones: {report.voidedLines} productos ({formatCrc(report.voidedLinesMinor)}). Cuentas anuladas: {report.checksVoided}. Abiertas: {report.checksOpen}.</p>
        </>
      )}

      </>)}

      {view === "revisar" && (
        <>
          <h2>Para revisar</h2>
          <p className={styles.muted}>Anulaciones, cortesías, descuentos, devoluciones y retiros. Son señales para conversar con el equipo, no conclusiones: cada una tiene motivo y quién la autorizó.</p>
          <div className={styles.scroll}>
            <table className={styles.table}>
              <thead><tr><th>Hora</th><th>Acción</th><th>Quién</th><th>Detalle</th></tr></thead>
              <tbody>
                {watch.slice(0, 50).map((a) => (
                  <tr key={a.id}>
                    <td>{formatDateTimeSeconds(a.at)}</td><td>{ACTION_LABEL[a.action] ?? a.action}</td><td>{a.actorEmail ?? "—"}</td>
                    <td>{[a.details.product, a.details.reason, typeof a.details.amount_minor === "number" ? formatCrc(a.details.amount_minor) : null, typeof a.details.gross_minor === "number" ? formatCrc(a.details.gross_minor) : null, a.details.approved_by ? "autorizado" : null].filter(Boolean).join(" · ")}</td>
                  </tr>
                ))}
                {watch.length === 0 && <tr><td colSpan={4}>Sin acciones sensibles recientes.</td></tr>}
              </tbody>
            </table>
          </div>
          {audit.length === 0 && <p className={styles.muted}>Todavía no hay acciones que revisar.</p>}
        </>
      )}

      <Sheet open={!!editing} onOpenChange={(o) => !o && setEditing(null)} title={editing ? `Editar ${editing.name}` : "Editar terminal"} description="El nombre y el tipo se pueden cambiar cuando quiera; el historial de turnos se conserva."
        cancel="Cancelar"
        actions={<Button block loading={busy} disabled={!editing || !editName.trim() || (editing.name === editName.trim() && editKind === editing.kind)}
          onClick={async () => { if (!editing) return; await run({ command: "terminal_save", venueId: v, id: editing.id, name: editName.trim(), kind: editKind }, "Terminal actualizada."); setEditing(null); }}>Guardar cambios</Button>}>
        <div className="stack">
          <TextField label="Nombre" value={editName} maxLength={40} onChange={(e) => setEditName(e.target.value)} />
          <SelectField label="Tipo" value={editKind} onChange={(e) => setEditKind(e.target.value)}>
            {KINDS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </SelectField>
          {editing && (
            <Button variant="secondary" block disabled={busy || !!editing.session} onClick={async () => { await run({ command: "terminal_save", venueId: v, id: editing.id, status: "retired" }, `«${editing.name}» se retiró. Puede restaurarla desde «Terminales retiradas».`); setEditing(null); }}>
              {editing.session ? "Cierre el turno para retirarla" : "Retirar terminal"}
            </Button>
          )}
        </div>
      </Sheet>
    </div>
  );
}
