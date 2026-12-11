"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Notice, StatusBadge, TextField } from "@/components/ui/primitives";
import { formatCrc, formatDate } from "@/lib/format";
import { posCommand } from "../client";
import styles from "@/features/platform/components/platform.module.css";

export type Timesheet = {
  from: string; to: string;
  people: { userId: string; name: string; minutes: number; shifts: number; open: number; adjusted: number }[];
  entries: { id: string; userId: string; name: string; clockIn: string; clockOut: string | null; businessDate: string; adjusted: boolean; minutes: number | null }[];
};
export type LossSignals = {
  from: string; to: string;
  people: { userId: string; name: string; salesCount: number; salesMinor: number; voids: number; voidsMinor: number; comps: number; compsMinor: number; discounts: number; discountsMinor: number; refunds: number; refundsMinor: number; tenderVoids: number; cashOuts: number; cashOutsMinor: number; approvedForOthers: number }[];
};
const hours = (m: number) => `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
/** Valor de entrada para <input type="datetime-local"> en hora de Costa Rica (UTC−6, sin horario de verano). */
const crLocal = (iso: string) => new Date(new Date(iso).getTime() - 6 * 3600_000).toISOString().slice(0, 16);
const fromCrLocal = (v: string) => (v ? new Date(`${v}:00-06:00`).toISOString() : null);

/** Asistencia y señales por persona. Las señales sirven para revisar y conversar; no son conclusiones sobre nadie. */
export function StaffOpsPanel({ sheet, signals, canManage }: { sheet: Timesheet | null; signals: LossSignals | null; canManage: boolean }) {
  const router = useRouter();
  const [edit, setEdit] = useState<{ id: string; clockIn: string; clockOut: string; reason: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  return (
    <div className={styles.stack}>
      {sheet && (
        <>
          <h2>Asistencia · {sheet.from === sheet.to ? sheet.from : `${sheet.from} a ${sheet.to}`}</h2>
          <p className={styles.muted}>Cada persona marca entrada y salida en la caja. Un turno nocturno cuenta en la jornada de su entrada.</p>
          {msg && <div aria-live="polite"><Notice tone={msg.tone} title={msg.tone === "success" ? "Listo" : "No se pudo"}>{msg.text}</Notice></div>}
          {sheet.people.length === 0 ? <p className={styles.muted}>Sin marcas en el período.</p> : (
            <div className={styles.scroll}>
              <table className={styles.table}>
                <thead><tr><th>Persona</th><th>Horas</th><th>Turnos</th><th>Abiertos</th><th>Corregidos</th></tr></thead>
                <tbody>{sheet.people.map((p) => <tr key={p.userId}><td>{p.name}</td><td>{hours(p.minutes)}</td><td>{p.shifts}</td><td>{p.open}</td><td>{p.adjusted}</td></tr>)}</tbody>
              </table>
            </div>
          )}
          {sheet.entries.length > 0 && (
            <details>
              <summary>Marcas ({sheet.entries.length})</summary>
              <div className={styles.scroll}>
                <table className={styles.table}>
                  <thead><tr><th>Persona</th><th>Jornada</th><th>Entrada</th><th>Salida</th><th>Duración</th>{canManage && <th />}</tr></thead>
                  <tbody>
                    {sheet.entries.map((e) => (
                      <tr key={e.id}>
                        <td>{e.name}{e.adjusted ? <> <StatusBadge tone="warning">Corregida</StatusBadge></> : null}</td><td>{e.businessDate}</td>
                        <td>{formatDate(e.clockIn)}</td><td>{e.clockOut ? formatDate(e.clockOut) : "Abierta"}</td><td>{e.minutes === null ? "—" : hours(e.minutes)}</td>
                        {canManage && <td><Button size="sm" variant="quiet" onClick={() => setEdit({ id: e.id, clockIn: crLocal(e.clockIn), clockOut: e.clockOut ? crLocal(e.clockOut) : "", reason: "" })}>Corregir</Button></td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
          {canManage && edit && (
            <fieldset className={styles.stack} aria-label="Corregir marca">
              <div className={styles.cards}>
                <TextField label="Entrada (hora de Costa Rica)" type="datetime-local" value={edit.clockIn} onChange={(e) => setEdit({ ...edit, clockIn: e.target.value })} />
                <TextField label="Salida" type="datetime-local" value={edit.clockOut} onChange={(e) => setEdit({ ...edit, clockOut: e.target.value })} />
                <TextField label="Motivo" value={edit.reason} maxLength={200} onChange={(e) => setEdit({ ...edit, reason: e.target.value })} />
              </div>
              <div className={styles.copy}>
                <Button loading={busy} disabled={!edit.reason.trim() || !edit.clockIn} onClick={async () => {
                  setBusy(true);
                  const r = await posCommand({ command: "time_adjust", entryId: edit.id, clockIn: fromCrLocal(edit.clockIn) ?? undefined, clockOut: fromCrLocal(edit.clockOut), reason: edit.reason.trim() });
                  setBusy(false);
                  setMsg(r.ok ? { tone: "success", text: "Marca corregida y auditada." } : { tone: "danger", text: r.message });
                  if (r.ok) { setEdit(null); router.refresh(); }
                }}>Guardar corrección</Button>
                <Button variant="quiet" onClick={() => setEdit(null)}>Cancelar</Button>
              </div>
            </fieldset>
          )}
        </>
      )}
      {signals && (
        <>
          <h2>Señales por persona · {signals.from === signals.to ? signals.from : `${signals.from} a ${signals.to}`}</h2>
          <p className={styles.muted}>Anulaciones, cortesías, descuentos, devoluciones y retiros junto al volumen de cobros de cada persona. Un número alto puede tener una explicación normal (más turnos, más mesas): revisá el detalle en la bitácora antes de concluir.</p>
          {signals.people.length === 0 ? <p className={styles.muted}>Sin actividad en el período.</p> : (
            <div className={styles.scroll}>
              <table className={styles.table}>
                <thead><tr><th>Persona</th><th>Cobros</th><th>Anulaciones</th><th>Cortesías</th><th>Descuentos</th><th>Devoluciones</th><th>Cobros anulados</th><th>Retiros</th><th>Autorizó a otros</th></tr></thead>
                <tbody>
                  {signals.people.map((p) => (
                    <tr key={p.userId}>
                      <td>{p.name}</td><td>{p.salesCount} · {formatCrc(p.salesMinor)}</td><td>{p.voids} · {formatCrc(p.voidsMinor)}</td><td>{p.comps} · {formatCrc(p.compsMinor)}</td>
                      <td>{p.discounts} · {formatCrc(p.discountsMinor)}</td><td>{p.refunds} · {formatCrc(p.refundsMinor)}</td><td>{p.tenderVoids}</td><td>{p.cashOuts} · {formatCrc(p.cashOutsMinor)}</td><td>{p.approvedForOthers}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
