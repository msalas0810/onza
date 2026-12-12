"use client";
import { useMemo, useState } from "react";
import { Sheet } from "@/components/ui/sheet";
import { Button, IconButton, Notice, TextField } from "@/components/ui/primitives";
import { Trash2 } from "lucide-react";
import { formatCrc } from "@/lib/format";
import { cashSuggestions, changeFor, parseColones, splitEvenColones, tipFor } from "../money";
import { METHOD_LABEL, type PosCheck, type TenderMethod } from "../types";
import styles from "./pos.module.css";

export type DraftTender = { method: TenderMethod; amountMinor: number; tipMinor?: number; tenderedMinor?: number; reference?: string };
const METHODS: TenderMethod[] = ["cash", "card_external", "sinpe", "transfer", "voucher", "other"];
const NEEDS_REF: TenderMethod[] = ["sinpe", "transfer", "voucher"];

/**
 * Cobro: uno o varios medios (pago mixto) y montos menores al saldo (pago parcial o división por partes). Lo que se muestra es
 * una propuesta; el servidor recalcula saldo y vuelto y rechaza cualquier exceso. La tarjeta se cobra en el datáfono del banco:
 * aquí solo se anota el monto y la autorización, nunca el número de la tarjeta.
 */
export function PaySheet({
  open,
  check,
  busy,
  error,
  onClose,
  onPay,
}: {
  open: boolean;
  check: PosCheck;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onPay: (tenders: DraftTender[]) => void;
}) {
  const [pending, setPending] = useState<DraftTender[]>([]);
  const [method, setMethod] = useState<TenderMethod>("cash");
  const [amount, setAmount] = useState("");
  const [tip, setTip] = useState("");
  const [tendered, setTendered] = useState("");
  const [reference, setReference] = useState("");
  const [parts, setParts] = useState(2);
  const [localError, setLocalError] = useState<string | null>(null);

  const planned = pending.reduce((s, t) => s + t.amountMinor, 0);
  const left = Math.max(check.dueMinor - planned, 0);
  const amountMinor = amount.trim() === "" ? left : parseColones(amount);
  const tipMinor = tip.trim() === "" ? 0 : parseColones(tip);
  const tenderedMinor = tendered.trim() === "" ? null : parseColones(tendered);
  const change = method === "cash" && tenderedMinor !== null && amountMinor !== null ? changeFor(tenderedMinor, amountMinor, tipMinor ?? 0) : null;
  const shares = useMemo(() => (check.dueMinor > 0 ? splitEvenColones(check.dueMinor, parts) : []), [check.dueMinor, parts]);

  /** Valida el formulario y devuelve el medio listo, o deja el motivo en pantalla. */
  function draftTender(): DraftTender | null {
    const fail = (message: string) => {
      setLocalError(message);
      return null;
    };
    setLocalError(null);
    if (amountMinor === null || amountMinor <= 0) return fail("Escribí un monto válido.");
    if (amountMinor > left) return fail("El monto supera lo que falta por cobrar.");
    if (tipMinor === null) return fail("La propina no es un monto válido.");
    if (NEEDS_REF.includes(method) && reference.trim() === "") return fail("Anotá la referencia del comprobante.");
    if (method === "cash" && tenderedMinor !== null && change === null) return fail("Lo entregado no alcanza.");
    const t: DraftTender = { method, amountMinor };
    if (tipMinor) t.tipMinor = tipMinor;
    if (method === "cash" && tenderedMinor !== null) t.tenderedMinor = tenderedMinor;
    if (reference.trim()) t.reference = reference.trim();
    return t;
  }
  function addTender() {
    const t = draftTender();
    if (!t) return;
    setPending((p) => [...p, t]);
    setAmount("");
    setTip("");
    setTendered("");
    setReference("");
  }
  /** Un solo medio (lo habitual): el botón principal lo valida y registra sin pasar por «Agregar». */
  function submit() {
    if (pending.length > 0) return onPay(pending);
    const t = draftTender();
    if (t) onPay([t]);
  }

  const reset = () => {
    setPending([]);
    setAmount("");
    setTip("");
    setTendered("");
    setReference("");
    setLocalError(null);
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          reset();
          onClose();
        }
      }}
      title={`Cobrar cuenta ${check.number}`}
      description={`Saldo ${formatCrc(check.dueMinor)}${check.paidMinor ? ` · ya pagado ${formatCrc(check.paidMinor)}` : ""}`}
      cancel="Cancelar"
      actions={
        <Button block loading={busy} disabled={pending.length === 0 && left <= 0} onClick={submit}>
          {pending.length === 0 ? `Cobrar ${formatCrc(amountMinor ?? left)} · ${METHOD_LABEL[method]}` : `Registrar ${formatCrc(planned)}${planned < check.dueMinor ? " (parcial)" : ""}`}
        </Button>
      }
    >
      <div className="stack">
        {(error || localError) && <Notice tone="danger" title="No se registró">{localError ?? error}</Notice>}
        <div className={styles.methods} role="group" aria-label="Medio de pago">
          {METHODS.map((m) => (
            <button key={m} type="button" className={styles.pick} aria-pressed={method === m} onClick={() => setMethod(m)}>
              {METHOD_LABEL[m]}
            </button>
          ))}
        </div>
        <div className={styles.formRow}>
          <TextField label="Monto (₡)" inputMode="decimal" placeholder={formatCrc(left)} value={amount} onChange={(e) => setAmount(e.target.value)} />
          <TextField label="Propina (₡)" inputMode="decimal" placeholder="0" value={tip} onChange={(e) => setTip(e.target.value)} />
        </div>
        <div className={styles.chipsRow} aria-label="Propina sugerida">
          {[5, 10, 15].map((p) => (
            <button key={p} type="button" className="chip" onClick={() => setTip(String(tipFor(amountMinor ?? left, p) / 100))}>
              Propina {p} %
            </button>
          ))}
        </div>
        {method === "cash" && (
          <>
            <TextField label="Entrega el cliente (₡)" inputMode="decimal" placeholder="Exacto" value={tendered} onChange={(e) => setTendered(e.target.value)}
              hint={change !== null ? `Vuelto: ${formatCrc(change)}` : undefined} />
            <div className={styles.chipsRow} aria-label="Billetes sugeridos">
              {cashSuggestions((amountMinor ?? left) + (tipMinor ?? 0)).map((v) => (
                <button key={v} type="button" className="chip" onClick={() => setTendered(String(v / 100))}>{formatCrc(v)}</button>
              ))}
            </div>
          </>
        )}
        {method !== "cash" && (
          <TextField
            label={method === "card_external" ? "Autorización o lote del datáfono (opcional)" : "Referencia del comprobante"}
            value={reference}
            maxLength={60}
            autoComplete="off"
            onChange={(e) => setReference(e.target.value)}
            hint="Nunca escribas el número de la tarjeta."
          />
        )}
        <Button variant="secondary" onClick={addTender} disabled={left <= 0}>Agregar {METHOD_LABEL[method].toLowerCase()} y sumar otro medio</Button>
        {pending.length > 0 && (
          <ul className={styles.pending} aria-label="Medios por registrar">
            {pending.map((t, i) => (
              <li key={i}>
                <span>{METHOD_LABEL[t.method]}{t.reference ? ` · ${t.reference}` : ""}{t.tipMinor ? ` · propina ${formatCrc(t.tipMinor)}` : ""}</span>
                <span className="row">
                  <strong>{formatCrc(t.amountMinor)}</strong>
                  <IconButton label={`Quitar ${METHOD_LABEL[t.method]}`} onClick={() => setPending((p) => p.filter((_, j) => j !== i))}>
                    <Trash2 size={18} aria-hidden="true" />
                  </IconButton>
                </span>
              </li>
            ))}
            <li><span>Falta</span><strong>{formatCrc(left)}</strong></li>
          </ul>
        )}
        <details>
          <summary>Dividir en partes iguales</summary>
          <div className={styles.chipsRow} style={{ marginTop: 8 }}>
            {[2, 3, 4, 5, 6].map((n) => (
              <button key={n} type="button" className="chip" aria-pressed={parts === n} onClick={() => setParts(n)}>{n} personas</button>
            ))}
          </div>
          <p className="muted">Cada parte: {shares.map((s) => formatCrc(s)).join(" · ")}. Tocá una para cobrarla.</p>
          <div className={styles.chipsRow}>
            {shares.map((s, i) => (
              <button key={i} type="button" className="chip" onClick={() => setAmount(String(Math.min(s, left) / 100))}>Parte {i + 1}</button>
            ))}
          </div>
        </details>
      </div>
    </Sheet>
  );
}
