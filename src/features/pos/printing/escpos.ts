/**
 * Generador de trabajos de impresión térmica en ESC/POS (recibo, comanda y apertura de gaveta). Funciones puras: producen bytes,
 * no abren ningún dispositivo. El envío al equipo (Web Serial, WebUSB, Bluetooth o una impresora de red por un puente local) vive
 * aparte y NO está verificado con hardware físico: ver `docs/operacion/impresion.md`.
 *
 * Comandos usados (conjunto básico de Epson ESC/POS, que la mayoría de térmicas de 58/80 mm acepta):
 *   ESC @ (inicializar) · ESC t n (página de códigos) · ESC a n (alineación) · ESC E n (negrita) · GS ! n (tamaño)
 *   LF · GS V 66 n (corte parcial con avance) · ESC p m t1 t2 (pulso de gaveta).
 * Texto en CP858 (incluye á é í ó ú ñ ü ¡ ¿ €), que es la página 19 en Epson.
 */
import type { PosCheck, PosLine } from "../types";
import { METHOD_LABEL } from "../types";

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

export type PaperWidth = 32 | 42 | 48; // columnas: 58 mm (32), 80 mm fuente B (42) y 80 mm fuente A (48)
export type DrawerPin = 2 | 5;

// CP858 para el español (no incluye todos los caracteres de Unicode: lo demás se degrada a «?»).
const CP858: Record<string, number> = {
  "á": 0xa0, "í": 0xa1, "ó": 0xa2, "ú": 0xa3, "ñ": 0xa4, "Ñ": 0xa5, "¿": 0xa8, "¡": 0xad, "é": 0x82, "ü": 0x81, "Á": 0xb5, "É": 0x90,
  "Í": 0xd6, "Ó": 0xe0, "Ú": 0xe9, "Ü": 0x9a, "€": 0xd5, "ª": 0xa6, "º": 0xa7, "°": 0xf8, "·": 0xfa, "–": 0x2d, "—": 0x2d, "‘": 0x27, "’": 0x27, "“": 0x22, "”": 0x22,
  "₡": 0x43, // sin glifo en CP858: se imprime «C» (el símbolo ₡ no existe en la página de códigos)
};

export function encodeText(text: string): number[] {
  const out: number[] = [];
  for (const ch of text.normalize("NFC")) {
    const code = ch.codePointAt(0)!;
    if (code >= 0x20 && code < 0x7f) out.push(code);
    else if (CP858[ch] !== undefined) out.push(CP858[ch]);
    else if (code === 0x09 || code === 0x0a) out.push(0x20);
    else out.push(0x3f);
  }
  return out;
}

/** Monto en unidades menores → «₡1 234» con el separador de miles que usa Costa Rica (espacio) y sin céntimos si son cero. */
export function formatMinor(minor: number): string {
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(minor);
  const colones = Math.floor(abs / 100);
  const cents = abs % 100;
  const grouped = String(colones).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${sign}C${grouped}${cents ? `,${String(cents).padStart(2, "0")}` : ""}`;
}

export class EscPosBuilder {
  private bytes: number[] = [];
  constructor(readonly columns: PaperWidth = 42) {
    this.raw(ESC, 0x40); // inicializar
    this.raw(ESC, 0x74, 19); // página de códigos CP858
  }
  raw(...b: number[]) { this.bytes.push(...b); return this; }
  text(s: string) { this.bytes.push(...encodeText(s)); return this; }
  line(s = "") { return this.text(s).raw(LF); }
  align(a: "left" | "center" | "right") { return this.raw(ESC, 0x61, a === "left" ? 0 : a === "center" ? 1 : 2); }
  bold(on: boolean) { return this.raw(ESC, 0x45, on ? 1 : 0); }
  /** Tamaño 1–4 (ancho y alto por igual). */
  size(n: 1 | 2 | 3 | 4) { return this.raw(GS, 0x21, ((n - 1) << 4) | (n - 1)); }
  rule(ch = "-") { return this.line(ch.repeat(this.columns)); }
  /** Dos columnas: texto a la izquierda y un valor alineado a la derecha; el texto se recorta si no cabe. */
  pair(left: string, right: string) {
    const room = Math.max(1, this.columns - right.length - 1);
    const l = left.length > room ? left.slice(0, room) : left;
    return this.line(l + " ".repeat(Math.max(1, this.columns - l.length - right.length)) + right);
  }
  /** Parte un texto largo en renglones del ancho del papel sin cortar palabras (salvo las más largas que el renglón). */
  wrap(s: string, indent = 0) {
    const width = this.columns - indent;
    for (const para of s.split(/\r?\n/)) {
      let cur = "";
      for (const word of para.split(/\s+/).filter(Boolean)) {
        let w = word;
        while (w.length > width) {
          if (cur) { this.line(" ".repeat(indent) + cur); cur = ""; }
          this.line(" ".repeat(indent) + w.slice(0, width)); w = w.slice(width);
        }
        if (!cur) cur = w;
        else if (cur.length + 1 + w.length <= width) cur += ` ${w}`;
        else { this.line(" ".repeat(indent) + cur); cur = w; }
      }
      this.line(" ".repeat(indent) + cur);
    }
    return this;
  }
  feed(n = 3) { return this.raw(ESC, 0x64, Math.min(n, 10)); }
  cut() { return this.raw(GS, 0x56, 66, 3); }
  /** Pulso de gaveta en el conector de la impresora (pin 2 o 5). 100 ms encendido y 100 ms apagado. */
  drawer(pin: DrawerPin = 2) { return this.raw(ESC, 0x70, pin === 2 ? 0 : 1, 50, 50); }
  build(): Uint8Array { return Uint8Array.from(this.bytes); }
}

/** Bytes de la apertura de gaveta por sí sola (la impresora la ejecuta; no hay forma de confirmar que abrió). */
export function drawerKick(pin: DrawerPin = 2): Uint8Array {
  return new EscPosBuilder(32).drawer(pin).build();
}

export type ReceiptOptions = {
  venueName: string; footer?: string; columns?: PaperWidth; openDrawer?: boolean; drawerPin?: DrawerPin; copy?: "customer" | "reprint";
  /** Datos fiscales ya emitidos. Si no hay, el recibo se rotula «Comprobante interno, no es factura electrónica». */
  fiscal?: { documentLabel: string; consecutive: string; key: string | null } | null;
};

const lineLabel = (l: PosLine) => `${l.quantity} ${l.name}`;
const activeLines = (c: PosCheck) => c.lines.filter((l) => l.status === "active");

/** Recibo para el cliente. Muestra montos solo del servidor (la cuenta ya viene calculada por la base). */
export function receiptJob(check: PosCheck, opt: ReceiptOptions): Uint8Array {
  const b = new EscPosBuilder(opt.columns ?? 42);
  b.align("center").bold(true).size(2).line(opt.venueName).size(1).bold(false);
  b.line(`Cuenta ${check.number}${check.spotLabel ? ` · ${check.spotLabel}` : ""}`);
  b.line(new Date(check.closedAt ?? check.openedAt).toLocaleString("es-CR", { timeZone: "America/Costa_Rica", dateStyle: "short", timeStyle: "short" }));
  if (opt.copy === "reprint") b.bold(true).line("*** REIMPRESIÓN ***").bold(false);
  b.align("left").rule();
  for (const l of activeLines(check)) {
    b.pair(lineLabel(l), l.comp ? "Cortesía" : formatMinor(l.grossMinor));
    for (const m of l.modifiers) b.line(`  + ${m.name}${m.priceDeltaMinor ? ` ${formatMinor(m.priceDeltaMinor)}` : ""}`);
    if (l.note) b.wrap(l.note, 2);
    if (l.discountMinor) b.pair("  Descuento", formatMinor(-l.discountMinor));
  }
  b.rule();
  b.pair("Subtotal", formatMinor(check.subtotalMinor));
  if (check.discountMinor + check.lineDiscountMinor) b.pair("Descuento", formatMinor(-(check.discountMinor + check.lineDiscountMinor)));
  if (check.serviceMinor) b.pair(`Servicio ${check.serviceRateBp / 100}%`, formatMinor(check.serviceMinor));
  b.pair("IVA incluido", formatMinor(check.taxMinor));
  b.bold(true).size(2).pair("TOTAL", formatMinor(check.totalMinor)).size(1).bold(false);
  if (check.tenders.length) {
    b.rule();
    for (const t of check.tenders.filter((x) => x.status === "captured")) {
      b.pair(METHOD_LABEL[t.method] ?? t.method, formatMinor(t.amountMinor));
      if (t.tipMinor) b.pair("  Propina", formatMinor(t.tipMinor));
      if (t.changeMinor) b.pair("  Vuelto", formatMinor(t.changeMinor));
    }
  }
  b.rule().align("center");
  if (opt.fiscal) {
    b.line(opt.fiscal.documentLabel).line(`N.º ${opt.fiscal.consecutive}`);
    if (opt.fiscal.key) b.wrap(`Clave: ${opt.fiscal.key}`);
  } else b.line("Comprobante interno, no es factura electrónica");
  if (opt.footer) b.wrap(opt.footer);
  b.feed(4).cut();
  if (opt.openDrawer) b.drawer(opt.drawerPin ?? 2);
  return b.build();
}

export type KitchenTicketOptions = { station: string; columns?: PaperWidth; reprint?: boolean; time?: Date };

/** Comanda de una estación: solo las líneas de esa estación, en grande y sin precios. */
export function kitchenTicketJob(check: PosCheck, lineIds: string[] | null, opt: KitchenTicketOptions): Uint8Array {
  const b = new EscPosBuilder(opt.columns ?? 42);
  const lines = activeLines(check).filter((l) => l.station === opt.station && (!lineIds || lineIds.includes(l.id)));
  b.align("center").bold(true).size(2).line(opt.station.toUpperCase()).size(1);
  b.size(2).line(`Cuenta ${check.number}`).size(1).bold(false);
  b.line(check.spotLabel ? `Mesa ${check.spotLabel}` : check.name ?? (check.kind === "quick" ? "Para llevar" : ""));
  if (check.serverName) b.line(`Atiende: ${check.serverName}`);
  b.line((opt.time ?? new Date()).toLocaleTimeString("es-CR", { timeZone: "America/Costa_Rica", hour: "2-digit", minute: "2-digit" }));
  if (opt.reprint) b.bold(true).line("*** REIMPRESIÓN ***").bold(false);
  b.align("left").rule("=");
  for (const l of lines) {
    b.bold(true).size(2).line(`${l.quantity} x ${l.name}`).size(1).bold(false);
    if (l.seat) b.line(`  Asiento ${l.seat}`);
    for (const m of l.modifiers) b.line(`  + ${m.name}`);
    if (l.note) { b.bold(true); b.wrap(`NOTA: ${l.note}`, 2); b.bold(false); }
    b.rule();
  }
  b.feed(3).cut();
  return b.build();
}

/** Bytes → texto hexadecimal («1b 40 …»): sirve para pruebas y para el «ver trabajo» de soporte sin hardware. */
export const toHex = (bytes: Uint8Array) => [...bytes].map((x) => x.toString(16).padStart(2, "0")).join(" ");
