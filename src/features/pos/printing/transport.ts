/**
 * Envío de bytes ESC/POS a una impresora térmica por Web Serial (Chrome y Edge de escritorio o Android; NO existe en Safari de iPhone).
 * Cubre impresoras serie, USB con puerto serie virtual y Bluetooth SPP. Impresoras de red o USB sin puerto serie quedan fuera: se usa la
 * impresión del navegador. Todo lo de aquí está SIN PROBAR con hardware real: ver docs/operacion/impresion.md.
 */
import { drawerKick } from "./escpos";

type SerialPortLike = {
  open(o: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  writable: WritableStream<Uint8Array> | null;
};
type SerialLike = { requestPort(): Promise<SerialPortLike>; getPorts(): Promise<SerialPortLike[]> };

const serial = (): SerialLike | null => (typeof navigator !== "undefined" && "serial" in navigator ? ((navigator as unknown as { serial: SerialLike }).serial) : null);

export const canUseSerial = () => serial() !== null;

export type PrinterSettings = { columns: 32 | 42 | 48; drawerPin: 2 | 5; baudRate: number; openDrawerOnCash: boolean };
export const DEFAULT_PRINTER: PrinterSettings = { columns: 42, drawerPin: 2, baudRate: 9600, openDrawerOnCash: true };
export const PRINTER_KEY = "onza-pos-printer";

export function readPrinter(raw: string): PrinterSettings {
  try {
    const j = JSON.parse(raw) as Partial<PrinterSettings>;
    return {
      columns: j.columns === 32 || j.columns === 48 ? j.columns : 42,
      drawerPin: j.drawerPin === 5 ? 5 : 2,
      baudRate: [9600, 19200, 38400, 57600, 115200].includes(j.baudRate ?? 0) ? (j.baudRate as number) : 9600,
      openDrawerOnCash: j.openDrawerOnCash !== false,
    };
  } catch {
    return DEFAULT_PRINTER;
  }
}

export type PrintResult = { ok: true } | { ok: false; reason: "unsupported" | "cancelled" | "failed"; message: string };

/** Envía el trabajo. La primera vez el navegador pide elegir el puerto (gesto de la persona); después reutiliza el ya autorizado. */
export async function sendToPrinter(bytes: Uint8Array, baudRate: number): Promise<PrintResult> {
  const s = serial();
  if (!s) return { ok: false, reason: "unsupported", message: "Este navegador no permite imprimir directo en la térmica. Usá Chrome o Edge, o la impresión del navegador." };
  let port: SerialPortLike;
  try {
    const known = await s.getPorts();
    port = known[0] ?? (await s.requestPort());
  } catch {
    return { ok: false, reason: "cancelled", message: "No se eligió ninguna impresora." };
  }
  try {
    await port.open({ baudRate });
  } catch (e) {
    // Ya abierto por una llamada anterior que no cerró: se intenta escribir igual.
    if (!(e instanceof Error && /already open/i.test(e.message))) return { ok: false, reason: "failed", message: "No pudimos abrir la impresora. Revisá que esté encendida y no la use otro programa." };
  }
  try {
    const w = port.writable?.getWriter();
    if (!w) return { ok: false, reason: "failed", message: "La impresora no acepta datos." };
    try { await w.write(bytes); } finally { w.releaseLock(); }
    await port.close().catch(() => undefined);
    return { ok: true };
  } catch {
    return { ok: false, reason: "failed", message: "Falló el envío a la impresora. Revisá el papel y la conexión." };
  }
}

/** Abre la gaveta sin preguntar nada, solo si la persona ya autorizó un puerto en este navegador. Si no hay, no hace nada (nunca falla el cobro). */
export async function kickDrawerIfGranted(pin: 2 | 5, baudRate: number): Promise<void> {
  const s = serial();
  if (!s) return;
  const port = (await s.getPorts().catch(() => []))[0];
  if (!port) return;
  const w = await port.open({ baudRate }).then(() => port.writable?.getWriter()).catch(() => undefined);
  if (!w) return;
  try { await w.write(drawerKick(pin)); } catch { /* el cobro ya está registrado */ } finally { w.releaseLock(); await port.close().catch(() => undefined); }
}
