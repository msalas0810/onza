"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Notice, SelectField, StatusBadge, TextField, Toggle } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/sheet";
import { formatCrc, formatDateTimeSeconds } from "@/lib/format";
import { newKey, posCommand } from "../client";
import { parseColones } from "../money";
import styles from "@/features/platform/components/platform.module.css";

export type FiscalSettings = {
  venueId: string; mode: "off" | "external" | "onza"; issuerIdType: string | null; issuerId: string | null; issuerName: string | null; branch: number; terminalNo: number;
  environment: "sandbox" | "production"; contingency: boolean; providerReady: boolean; providerNote: string;
};
export type FiscalDoc = {
  id: string; checkId: string; checkNumber: number | null; docType: "tiquete" | "factura" | "nota_credito" | "nota_debito" | "external"; consecutive: string | null; clave: string | null;
  status: "pending_signature" | "signed" | "submitted" | "accepted" | "rejected" | "contingency" | "canceled" | "external"; situation: number; reason: string | null;
  totalMinor: number; taxMinor: number; externalRef: string | null; attempts: number; lastMessage: string | null; createdAt: string; receiverName: string | null; canSubmit: boolean; submitBlockedReason: string;
};
export type FiscalList = { venueId: string; counts: Record<string, number>; documents: FiscalDoc[] };

export const DOC_LABEL: Record<FiscalDoc["docType"], string> = { tiquete: "Tiquete electrónico", factura: "Factura electrónica", nota_credito: "Nota de crédito", nota_debito: "Nota de débito", external: "Factura externa" };
export const DOC_STATUS: Record<FiscalDoc["status"], [tone: "neutral" | "success" | "warning" | "danger", label: string]> = {
  pending_signature: ["warning", "Pendiente de firma"], signed: ["neutral", "Firmado"], submitted: ["neutral", "Enviado"], accepted: ["success", "Aceptado"],
  rejected: ["danger", "Rechazado"], contingency: ["warning", "En contingencia"], canceled: ["neutral", "Anulado"], external: ["success", "Registrado (externo)"],
};
const MODE_LABEL = { off: "Desactivada", external: "Con un sistema externo", onza: "Con Onza (núcleo, sin envío a Hacienda)" } as const;

/**
 * Facturación electrónica. Honestidad ante todo: Onza lleva consecutivos, clave y la cola de comprobantes, pero todavía NO genera el XML, no firma
 * ni envía a Hacienda (falta certificado del emisor y proveedor). Un comprobante pendiente de firma no es una factura válida.
 */
export function FiscalPanel({ venueId, settings, list, canManage }: { venueId: string; settings: FiscalSettings; list: FiscalList; canManage: boolean }) {
  const router = useRouter();
  const [form, setForm] = useState({ mode: settings.mode, issuerIdType: settings.issuerIdType ?? "02", issuerId: settings.issuerId ?? "", issuerName: settings.issuerName ?? "", branch: String(settings.branch), terminalNo: String(settings.terminalNo), environment: settings.environment, contingency: settings.contingency });
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [target, setTarget] = useState<{ doc: FiscalDoc; kind: "cancel" | "credit" | "debit" } | null>(null);
  const [reason, setReason] = useState("");
  const [amount, setAmount] = useState("");
  const [sheetError, setSheetError] = useState<string | null>(null);
  const set = (patch: Partial<typeof form>) => { setForm((f) => ({ ...f, ...patch })); setDirty(true); };

  const save = async () => {
    setBusy(true);
    const r = await posCommand({
      command: "fiscal_settings_save", venueId, mode: form.mode, issuerIdType: form.issuerIdType, ...(form.issuerId ? { issuerId: form.issuerId.replace(/\D/g, "") } : {}),
      ...(form.issuerName.trim() ? { issuerName: form.issuerName.trim() } : {}), branch: Number(form.branch) || 1, terminalNo: Number(form.terminalNo) || 1, environment: form.environment, contingency: form.contingency,
    });
    setBusy(false);
    if (!r.ok) return setMsg({ tone: "danger", text: r.message });
    setDirty(false);
    setMsg({ tone: "success", text: "Configuración guardada." });
    router.refresh();
  };
  const discard = () => {
    setForm({ mode: settings.mode, issuerIdType: settings.issuerIdType ?? "02", issuerId: settings.issuerId ?? "", issuerName: settings.issuerName ?? "", branch: String(settings.branch), terminalNo: String(settings.terminalNo), environment: settings.environment, contingency: settings.contingency });
    setDirty(false);
  };
  const retry = async (d: FiscalDoc) => {
    setBusy(true);
    const r = await posCommand({ command: "fiscal_retry", documentId: d.id });
    setBusy(false);
    setMsg(r.ok ? { tone: "success", text: "Vuelve a la cola de firma." } : { tone: "danger", text: r.message });
    if (r.ok) router.refresh();
  };
  const submitSheet = async () => {
    if (!target) return;
    if (reason.trim().length < 3) return setSheetError("Escribí el motivo (mínimo 3 letras).");
    let body: Record<string, unknown>;
    if (target.kind === "cancel") body = { command: "fiscal_cancel", documentId: target.doc.id, reason: reason.trim() };
    else {
      const a = amount.trim() ? parseColones(amount) : null;
      if (target.kind === "debit" && a === null) return setSheetError("Indicá el monto de la nota de débito.");
      if (amount.trim() && a === null) return setSheetError("Revisá el monto.");
      body = { command: target.kind === "credit" ? "fiscal_credit_note" : "fiscal_debit_note", documentId: target.doc.id, reason: reason.trim(), ...(a !== null ? { amountMinor: a } : {}), idempotencyKey: newKey("fiscal") };
    }
    setBusy(true);
    const r = await posCommand(body);
    setBusy(false);
    if (!r.ok) return setSheetError(r.message);
    setTarget(null); setReason(""); setAmount("");
    setMsg({ tone: "success", text: target.kind === "cancel" ? "Comprobante anulado. La cuenta puede emitir de nuevo." : "Nota creada y pendiente de firma." });
    router.refresh();
  };

  const external = form.mode === "external";
  return (
    <div className={styles.stack}>
      <h2>Facturación electrónica</h2>
      <Notice tone="warning" title="Estado real de la integración">{settings.providerNote} Un comprobante «pendiente de firma» todavía no es una factura válida ante Hacienda.</Notice>
      {msg && <div aria-live="polite"><Notice tone={msg.tone} title={msg.tone === "success" ? "Listo" : "No se pudo"}>{msg.text}</Notice></div>}
      {canManage && (
        <fieldset className={styles.stack} aria-label="Configuración fiscal">
          <div className={styles.cards}>
            <SelectField label="Modo" value={form.mode} onChange={(e) => set({ mode: e.target.value as typeof form.mode })} hint={external ? "Se registra el número del comprobante emitido por el otro sistema; no se duplica." : undefined}>
              {Object.entries(MODE_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </SelectField>
            <SelectField label="Tipo de identificación del emisor" value={form.issuerIdType} onChange={(e) => set({ issuerIdType: e.target.value })}>
              <option value="01">Cédula física</option><option value="02">Cédula jurídica</option><option value="03">DIMEX</option><option value="04">NITE</option>
            </SelectField>
            <TextField label="Identificación del emisor" inputMode="numeric" value={form.issuerId} maxLength={12} onChange={(e) => set({ issuerId: e.target.value })} />
            <TextField label="Nombre o razón social" value={form.issuerName} maxLength={100} onChange={(e) => set({ issuerName: e.target.value })} />
            <TextField label="Sucursal" type="number" inputMode="numeric" min={1} max={999} value={form.branch} onChange={(e) => set({ branch: e.target.value })} />
            <TextField label="Terminal" type="number" inputMode="numeric" min={1} max={99999} value={form.terminalNo} onChange={(e) => set({ terminalNo: e.target.value })} />
            <SelectField label="Ambiente" value={form.environment} onChange={(e) => set({ environment: e.target.value as typeof form.environment })} hint="Producción solo con certificado y proveedor aprobados.">
              <option value="sandbox">Pruebas</option><option value="production">Producción</option>
            </SelectField>
          </div>
          <Toggle label="Contingencia (sin conexión con Hacienda)" checked={form.contingency} onChange={(v) => set({ contingency: v })} />
          <p className="row wrap">
            <Button loading={busy} disabled={!dirty} onClick={save}>Guardar configuración</Button>
            <Button variant="quiet" disabled={!dirty || busy} onClick={discard}>Cancelar cambios</Button>
          </p>
        </fieldset>
      )}
      <h3>Comprobantes</h3>
      <p className={styles.muted}>{Object.entries(list.counts).map(([s, n]) => `${DOC_STATUS[s as FiscalDoc["status"]]?.[1] ?? s}: ${n}`).join(" · ") || "Todavía no hay comprobantes."}</p>
      {list.documents.length > 0 && (
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead><tr><th>Fecha</th><th>Cuenta</th><th>Tipo</th><th>Consecutivo</th><th>Total</th><th>Estado</th><th>Acciones</th></tr></thead>
            <tbody>
              {list.documents.map((d) => (
                <tr key={d.id}>
                  <td>{formatDateTimeSeconds(d.createdAt)}</td><td>{d.checkNumber ?? "—"}</td><td>{DOC_LABEL[d.docType]}{d.receiverName ? ` · ${d.receiverName}` : ""}</td>
                  <td>{d.consecutive ?? d.externalRef ?? "—"}</td><td>{formatCrc(d.totalMinor)}</td>
                  <td><StatusBadge tone={DOC_STATUS[d.status][0]}>{DOC_STATUS[d.status][1]}</StatusBadge>{d.lastMessage ? <><br /><span className={styles.muted}>{d.lastMessage}</span></> : null}</td>
                  <td>
                    <span className="row wrap">
                      {(d.status === "rejected" || d.status === "contingency") && <Button size="sm" variant="secondary" disabled={busy || d.attempts >= 5} onClick={() => retry(d)}>Reintentar</Button>}
                      {canManage && ["pending_signature", "contingency", "rejected"].includes(d.status) && <Button size="sm" variant="quiet" onClick={() => { setTarget({ doc: d, kind: "cancel" }); setReason(""); setSheetError(null); }}>Anular</Button>}
                      {canManage && d.status === "accepted" && (d.docType === "tiquete" || d.docType === "factura") && (
                        <>
                          <Button size="sm" variant="secondary" onClick={() => { setTarget({ doc: d, kind: "credit" }); setReason(""); setAmount(""); setSheetError(null); }}>Nota de crédito</Button>
                          <Button size="sm" variant="quiet" onClick={() => { setTarget({ doc: d, kind: "debit" }); setReason(""); setAmount(""); setSheetError(null); }}>Nota de débito</Button>
                        </>
                      )}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Sheet open={!!target} onOpenChange={(o) => !o && setTarget(null)} cancel="Cancelar"
        title={target?.kind === "cancel" ? "Anular comprobante" : target?.kind === "credit" ? "Nota de crédito" : "Nota de débito"}
        description={target ? `${DOC_LABEL[target.doc.docType]} ${target.doc.consecutive ?? ""} · ${formatCrc(target.doc.totalMinor)}` : undefined}
        actions={<Button block variant={target?.kind === "cancel" ? "danger" : "primary"} loading={busy} onClick={submitSheet}>{target?.kind === "cancel" ? "Anular comprobante" : "Crear nota"}</Button>}>
        <div className={styles.stack}>
          {sheetError && <div aria-live="polite"><Notice tone="danger" title="Revisá">{sheetError}</Notice></div>}
          <TextField label="Motivo" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
          {target && target.kind !== "cancel" && <TextField label={target.kind === "credit" ? "Monto (₡, vacío = todo lo pendiente)" : "Monto (₡)"} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />}
          {target?.kind === "cancel" && <p className={styles.muted}>Solo se anula un comprobante que Hacienda no aceptó. Uno aceptado se corrige con una nota de crédito.</p>}
        </div>
      </Sheet>
    </div>
  );
}
