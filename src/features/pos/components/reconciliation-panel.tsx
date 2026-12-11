"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Notice, SelectField, StatusBadge, TextField } from "@/components/ui/primitives";
import { formatCrc } from "@/lib/format";
import { posCommand } from "../client";
import { parseColones } from "../money";
import { METHOD_LABEL } from "../types";
import styles from "@/features/platform/components/platform.module.css";

export type ReconRow = { businessDate: string; method: "card_external" | "sinpe" | "transfer"; recordedMinor: number; declaredMinor: number | null; differenceMinor: number | null; status: "pending" | "matched" | "difference" | "empty"; reference: string | null; note: string | null; corrections: number };
export type Reconciliation = { from: string; to: string; toleranceMinor: number; rows: ReconRow[] };
const STATUS = { pending: ["warning", "Sin declarar"], matched: ["success", "Cuadra"], difference: ["danger", "Diferencia"], empty: ["neutral", "Sin movimiento"] } as const;

/**
 * Conciliación: lo que Onza registró por jornada y método frente al cierre del datáfono o el estado de cuenta. La cifra
 * declarada la anota gerencia; Onza no consulta bancos. Corregir es declarar de nuevo (la anterior queda en el historial).
 */
export function ReconciliationPanel({ venueId, data, canManage }: { venueId: string; data: Reconciliation; canManage: boolean }) {
  const router = useRouter();
  const [day, setDay] = useState(data.to);
  const [method, setMethod] = useState<ReconRow["method"]>("card_external");
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "danger" | "warning"; text: string } | null>(null);
  return (
    <div className={styles.stack}>
      <h2>Conciliación de cobros</h2>
      <p className={styles.muted}>Datáfono externo, SINPE Móvil y transferencias de {data.from} a {data.to}. Tolerancia: {formatCrc(data.toleranceMinor)}. Una diferencia es para revisar, no una conclusión.</p>
      {msg && <div aria-live="polite"><Notice tone={msg.tone} title={msg.tone === "success" ? "Listo" : msg.tone === "warning" ? "Revisar" : "No se pudo"}>{msg.text}</Notice></div>}
      {data.rows.length === 0 ? <p className={styles.muted}>No hay cobros electrónicos en el período.</p> : (
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead><tr><th>Jornada</th><th>Método</th><th>Registrado en Onza</th><th>Declarado</th><th>Diferencia</th><th>Estado</th></tr></thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={`${r.businessDate}-${r.method}`}>
                  <td>{r.businessDate}</td><td>{METHOD_LABEL[r.method]}</td><td>{formatCrc(r.recordedMinor)}</td>
                  <td>{r.declaredMinor === null ? "—" : formatCrc(r.declaredMinor)}{r.reference ? ` · ${r.reference}` : ""}{r.corrections > 0 ? ` (${r.corrections} corrección${r.corrections > 1 ? "es" : ""})` : ""}</td>
                  <td>{r.differenceMinor === null ? "—" : formatCrc(r.differenceMinor)}</td>
                  <td><StatusBadge tone={STATUS[r.status][0]}>{STATUS[r.status][1]}</StatusBadge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {canManage && (
        <fieldset className={styles.stack} aria-label="Declarar cierre">
          <div className={styles.cards}>
            <TextField label="Jornada" type="date" value={day} max={data.to} onChange={(e) => setDay(e.target.value)} />
            <SelectField label="Método" value={method} onChange={(e) => setMethod(e.target.value as ReconRow["method"])}>
              <option value="card_external">{METHOD_LABEL.card_external}</option><option value="sinpe">{METHOD_LABEL.sinpe}</option><option value="transfer">{METHOD_LABEL.transfer}</option>
            </SelectField>
            <TextField label="Total declarado (₡)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} hint="Cierre de lote del datáfono o total del estado de cuenta" />
            <TextField label="Referencia (opcional)" value={reference} maxLength={60} onChange={(e) => setReference(e.target.value)} hint="Número de lote o de estado. Nunca un número de tarjeta." />
            <TextField label="Nota (opcional)" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
          </div>
          <p><Button loading={busy} onClick={async () => {
            const minor = parseColones(amount);
            if (minor === null || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return setMsg({ tone: "danger", text: "Revisá la jornada y el total." });
            setBusy(true);
            const r = await posCommand<{ differenceMinor: number }>({ command: "settlement_record", venueId, businessDate: day, method, declaredMinor: minor, ...(reference.trim() ? { reference: reference.trim() } : {}), ...(note.trim() ? { note: note.trim() } : {}) });
            setBusy(false);
            if (!r.ok) return setMsg({ tone: "danger", text: r.message });
            setAmount(""); setReference(""); setNote("");
            setMsg(Math.abs(r.result.differenceMinor) <= data.toleranceMinor ? { tone: "success", text: "Declaración guardada: cuadra." } : { tone: "warning", text: `Declaración guardada con una diferencia de ${formatCrc(r.result.differenceMinor)}.` });
            router.refresh();
          }}>Guardar declaración</Button></p>
        </fieldset>
      )}
    </div>
  );
}
