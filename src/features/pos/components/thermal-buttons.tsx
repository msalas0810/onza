"use client";
import { useState } from "react";
import { Printer, Settings2 } from "lucide-react";
import { Button, Notice, SelectField, Toggle } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/sheet";
import { useStored, writeStored } from "../local-store";
import { drawerKick, kitchenTicketJob, receiptJob } from "../printing/escpos";
import { PRINTER_KEY, canUseSerial, readPrinter, sendToPrinter } from "../printing/transport";
import type { PosCheck } from "../types";

/**
 * Impresión térmica del dispositivo: recibo, comanda por estación y apertura de gaveta. La configuración vive en este dispositivo (la impresora está
 * conectada a él). Estado honesto: la codificación ESC/POS está probada con pruebas automáticas; el envío a una impresora real NO se ha verificado.
 */
export function ThermalButtons({ check, venueName, footer, stations }: { check: PosCheck; venueName: string; footer?: string; stations: string[] }) {
  const raw = useStored(PRINTER_KEY);
  const cfg = readPrinter(raw || "{}");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "danger" | "warning"; text: string } | null>(null);
  const supported = canUseSerial();

  const run = async (label: string, bytes: Uint8Array) => {
    setBusy(true);
    const r = await sendToPrinter(bytes, cfg.baudRate);
    setBusy(false);
    setMsg(r.ok ? { tone: "success", text: `${label}: enviado a la impresora. Confirmá que salió el papel.` } : { tone: r.reason === "cancelled" ? "warning" : "danger", text: r.message });
  };
  const save = (patch: Partial<typeof cfg>) => writeStored(PRINTER_KEY, JSON.stringify({ ...cfg, ...patch }));

  return (
    <>
      <Button size="sm" variant="quiet" disabled={busy} onClick={() => { setMsg(null); setOpen(true); }}><Printer size={16} aria-hidden="true" /> Térmica</Button>
      <Sheet open={open} onOpenChange={setOpen} cancel="Cerrar" title="Impresora térmica" description={`Cuenta #${check.number}. La configuración se guarda solo en este dispositivo.`}>
        <div className="stack">
          {!supported && <Notice tone="warning" title="Este navegador no imprime directo">Usá Chrome o Edge de escritorio o Android para la impresora térmica. En iPhone queda la impresión del navegador (botón «Recibo»).</Notice>}
          {msg && <div aria-live="polite"><Notice tone={msg.tone} title={msg.tone === "success" ? "Listo" : msg.tone === "warning" ? "Cancelado" : "No se pudo"}>{msg.text}</Notice></div>}
          <div className="row wrap">
            <Button disabled={!supported || busy} loading={busy} onClick={() => run("Recibo", receiptJob(check, { venueName, footer, columns: cfg.columns, drawerPin: cfg.drawerPin, openDrawer: false }))}>Imprimir recibo</Button>
            {stations.map((st) => (
              <Button key={st} variant="secondary" disabled={!supported || busy} onClick={() => run(`Comanda ${st}`, kitchenTicketJob(check, null, { station: st, columns: cfg.columns, reprint: true }))}>Comanda: {st}</Button>
            ))}
            <Button variant="secondary" disabled={!supported || busy} onClick={() => run("Gaveta", drawerKick(cfg.drawerPin))}>Abrir gaveta</Button>
          </div>
          <h3 className="t-label"><Settings2 size={16} aria-hidden="true" /> Configuración de este dispositivo</h3>
          <SelectField label="Ancho del papel" value={cfg.columns} onChange={(e) => save({ columns: Number(e.target.value) as 32 | 42 | 48 })}>
            <option value={32}>58 mm (32 columnas)</option><option value={42}>80 mm (42 columnas)</option><option value={48}>80 mm, fuente A (48 columnas)</option>
          </SelectField>
          <SelectField label="Pin de la gaveta" value={cfg.drawerPin} onChange={(e) => save({ drawerPin: Number(e.target.value) as 2 | 5 })}>
            <option value={2}>Pin 2 (lo más común)</option><option value={5}>Pin 5</option>
          </SelectField>
          <SelectField label="Velocidad (baudios)" value={cfg.baudRate} onChange={(e) => save({ baudRate: Number(e.target.value) })} hint="La indicada en el manual de la impresora">
            {[9600, 19200, 38400, 57600, 115200].map((b) => <option key={b} value={b}>{b}</option>)}
          </SelectField>
          <Toggle label="Abrir la gaveta al cobrar en efectivo" checked={cfg.openDrawerOnCash} onChange={(v) => save({ openDrawerOnCash: v })} />
          <Button variant="quiet" onClick={() => { writeStored(PRINTER_KEY, ""); setMsg(null); }}>Restablecer configuración</Button>
        </div>
      </Sheet>
    </>
  );
}
