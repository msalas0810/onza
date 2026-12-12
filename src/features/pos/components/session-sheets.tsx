"use client";
import { useState } from "react";
import { Sheet } from "@/components/ui/sheet";
import { Button, Notice, SegmentedControl, TextField } from "@/components/ui/primitives";
import { formatCrc, formatDate } from "@/lib/format";
import { CRC_DENOMINATIONS, countDrawer, parseColones } from "../money";
import { METHOD_LABEL, type SessionSummary, type TenderMethod } from "../types";
import styles from "./pos.module.css";

export function OpenSessionSheet({ open, terminal, busy, error, onClose, onOpen }: {
  open: boolean; terminal: string; busy: boolean; error: string | null; onClose: () => void; onOpen: (floatMinor: number) => void;
}) {
  const [value, setValue] = useState("");
  const minor = value.trim() === "" ? 0 : parseColones(value);
  return (
    <Sheet open={open} onOpenChange={(n) => !n && onClose()} title={`Abrir turno · ${terminal}`} description="Contá el fondo de la gaveta antes de empezar."
      cancel="Cancelar"
      actions={<Button block loading={busy} disabled={minor === null} onClick={() => minor !== null && onOpen(minor)}>Abrir turno con {formatCrc(minor ?? 0)}</Button>}>
      <div className="stack">
        {error && <Notice tone="danger" title="No se abrió">{error}</Notice>}
        <TextField label="Fondo inicial (₡)" inputMode="decimal" placeholder="0" value={value} onChange={(e) => setValue(e.target.value)} error={minor === null ? "Monto no válido" : undefined} />
      </div>
    </Sheet>
  );
}

export function CashMoveSheet({ open, busy, error, onClose, onMove }: {
  open: boolean; busy: boolean; error: string | null; onClose: () => void; onMove: (kind: "cash_in" | "cash_out", amountMinor: number, reason: string) => void;
}) {
  const [kind, setKind] = useState<"cash_in" | "cash_out">("cash_out");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const minor = parseColones(value);
  return (
    <Sheet open={open} onOpenChange={(n) => !n && onClose()} title="Movimiento de efectivo" description="Cada ingreso o retiro queda registrado con tu nombre y el motivo."
      cancel="Cancelar"
      actions={<Button block loading={busy} disabled={!minor || reason.trim().length < 2} onClick={() => minor && onMove(kind, minor, reason.trim())}>Registrar</Button>}>
      <div className="stack">
        {error && <Notice tone="danger" title="No se registró">{error}</Notice>}
        <SegmentedControl label="Tipo" value={kind} onChange={setKind} options={[{ value: "cash_out", label: "Retiro" }, { value: "cash_in", label: "Ingreso" }]} />
        <TextField label="Monto (₡)" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
        <TextField label="Motivo" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} placeholder="Ej.: depósito, compra de hielo, cambio del banco" />
      </div>
    </Sheet>
  );
}

export function CloseSessionSheet({ open, expectedMinor, tolerance, busy, error, onClose, onCloseSession }: {
  open: boolean; expectedMinor: number | null; tolerance: number; busy: boolean; error: string | null; onClose: () => void;
  onCloseSession: (countedMinor: number, denominations: Record<string, number>, note: string) => void;
}) {
  const [counts, setCounts] = useState<Record<number, number>>({});
  const [note, setNote] = useState("");
  const counted = countDrawer(counts);
  const diff = expectedMinor === null ? null : counted - expectedMinor;
  const bigDiff = diff !== null && Math.abs(diff) > tolerance;
  return (
    <Sheet open={open} onOpenChange={(n) => !n && onClose()} title="Cerrar turno (arqueo)" description="Contá la gaveta por denominación. El sistema compara con el efectivo esperado."
      cancel="Cancelar"
      actions={<Button block loading={busy} disabled={bigDiff && note.trim().length < 3} onClick={() => onCloseSession(counted, Object.fromEntries(Object.entries(counts).filter(([, n]) => n > 0).map(([d, n]) => [d, n])), note.trim())}>Cerrar turno con {formatCrc(counted)}</Button>}>
      <div className="stack">
        {error && <Notice tone="danger" title="No se cerró">{error}</Notice>}
        <div className={styles.denoms}>
          {CRC_DENOMINATIONS.map((d) => (
            <TextField key={d} label={`₡${d.toLocaleString("es-CR")}`} inputMode="numeric" value={counts[d] ? String(counts[d]) : ""} placeholder="0"
              onChange={(e) => setCounts((c) => ({ ...c, [d]: Math.max(0, Math.trunc(Number(e.target.value.replace(/\D/g, "")) || 0)) }))} />
          ))}
        </div>
        <dl className={styles.report}>
          <dt>Contado</dt><dd>{formatCrc(counted)}</dd>
          {expectedMinor !== null && <><dt>Esperado</dt><dd>{formatCrc(expectedMinor)}</dd></>}
          {diff !== null && <><dt>Diferencia</dt><dd>{diff > 0 ? "+" : ""}{formatCrc(diff)}</dd></>}
        </dl>
        {bigDiff && <Notice tone="warning" title="Diferencia mayor a la tolerancia">Escribí una nota. Gerencia debe autorizar el cierre.</Notice>}
        <TextField label="Nota del cierre" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
      </div>
    </Sheet>
  );
}

/** Resumen de turno (X durante el turno, Z al cerrarlo): ventas por medio, propinas, devoluciones y gaveta. */
export function SessionReport({ report }: { report: SessionSummary }) {
  return (
    <div className="stack">
      <p className="muted">{report.terminal} · jornada {report.businessDate} · abierto {formatDate(report.openedAt)}{report.closedAt ? ` · cerrado ${formatDate(report.closedAt)}` : ""}</p>
      <dl className={styles.report}>
        {Object.entries(report.byMethod).map(([m, v]) => (
          <span key={m} style={{ display: "contents" }}><dt>{METHOD_LABEL[m as TenderMethod] ?? m} ({v.count})</dt><dd>{formatCrc(v.amountMinor)}</dd></span>
        ))}
        <dt>Cobros (sin propinas)</dt><dd>{formatCrc(report.paymentsMinor)}</dd>
        <dt>Propinas</dt><dd>{formatCrc(report.tipsMinor)}</dd>
        <dt>Devoluciones</dt><dd>{formatCrc(report.refundsMinor)}</dd>
        <dt>Fondo inicial</dt><dd>{formatCrc(report.openingFloatMinor)}</dd>
        <dt>Ingresos de efectivo</dt><dd>{formatCrc(report.cashInMinor)}</dd>
        <dt>Retiros de efectivo</dt><dd>{formatCrc(report.cashOutMinor)}</dd>
        <dt>Efectivo esperado</dt><dd><strong>{formatCrc(report.expectedCashMinor)}</strong></dd>
        {report.countedCashMinor !== null && <><dt>Efectivo contado</dt><dd>{formatCrc(report.countedCashMinor)}</dd></>}
        {report.differenceMinor !== null && <><dt>Diferencia</dt><dd>{formatCrc(report.differenceMinor)}</dd></>}
        <dt>Cuentas cobradas</dt><dd>{report.checksPaid}</dd>
        <dt>Cobros anulados</dt><dd>{report.voidedTenders}</dd>
      </dl>
    </div>
  );
}
