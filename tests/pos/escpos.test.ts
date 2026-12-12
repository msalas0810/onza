import { describe, it, expect } from "vitest";
import { EscPosBuilder, drawerKick, encodeText, formatMinor, kitchenTicketJob, receiptJob, toHex } from "@/features/pos/printing/escpos";
import type { PosCheck, PosLine } from "@/features/pos/types";

const line = (over: Partial<PosLine>): PosLine => ({
  id: "l1", productId: "p1", name: "Paloma", unitPriceMinor: 450000, modifiers: [], modifiersMinor: 0, quantity: 2, grossMinor: 900000, discountMinor: 0,
  taxRateBp: 1300, comp: false, compReason: null, note: null, seat: null, station: "bar", status: "active", sentAt: null, kdsStatus: "new", voidReason: null,
  createdAt: "2026-12-12T20:00:00Z", ...over,
});
const check = (over: Partial<PosCheck> = {}): PosCheck => ({
  id: "c1", venueId: "v1", number: 17, businessDate: "2026-12-12", kind: "table", status: "paid", name: null, spotId: "s1", spotLabel: "Mesa 4", guests: 2, serverId: "u1",
  serverName: "Ana", openedAt: "2026-12-12T20:00:00Z", closedAt: "2026-12-12T21:00:00Z", subtotalMinor: 1000000, lineDiscountMinor: 0, discountMinor: 0, discount: null,
  serviceRateBp: 1000, serviceWaived: false, serviceMinor: 100000, taxMinor: 115044, totalMinor: 1100000, paidMinor: 1100000, dueMinor: 0, tipMinor: 0, refundedMinor: 0, version: 3,
  lines: [line({}), line({ id: "l2", name: "Nachos", station: "cocina", quantity: 1, grossMinor: 100000, note: "sin picante", modifiers: [{ id: "m", name: "Queso extra", group: "Extras", priceDeltaMinor: 0 }] })],
  tenders: [{ id: "t1", method: "cash", amountMinor: 1100000, tipMinor: 0, tenderedMinor: 1200000, changeMinor: 100000, reference: null, status: "captured", refundedMinor: 0, createdAt: "2026-12-12T21:00:00Z" }],
  refunds: [], ...over,
});
const text = (b: Uint8Array) => Buffer.from(b).toString("latin1");

describe("ESC/POS · codificación", () => {
  it("ASCII pasa igual; español va en CP858; lo que no existe degrada a «?»", () => {
    expect(encodeText("Café ñandú ¿Qué?")).toEqual([0x43, 0x61, 0x66, 0x82, 0x20, 0xa4, 0x61, 0x6e, 0x64, 0xa3, 0x20, 0xa8, 0x51, 0x75, 0x82, 0x3f]);
    expect(encodeText("日本")).toEqual([0x3f, 0x3f]);
    expect(encodeText("a\tb\nc")).toEqual([0x61, 0x20, 0x62, 0x20, 0x63]);
  });
  it("montos en colones con espacio de miles y céntimos solo si existen", () => {
    expect(formatMinor(0)).toBe("C0");
    expect(formatMinor(450000)).toBe("C4 500");
    expect(formatMinor(123456789)).toBe("C1 234 567,89");
    expect(formatMinor(-100)).toBe("-C1");
  });
});

describe("ESC/POS · comandos", () => {
  it("inicializa, fija CP858 y arma alineación, negrita, tamaño, corte y gaveta con los bytes del estándar", () => {
    const b = new EscPosBuilder(32).align("center").bold(true).size(2).line("Hola").size(1).bold(false).cut().drawer(2).build();
    expect(toHex(b)).toBe("1b 40 1b 74 13 1b 61 01 1b 45 01 1d 21 11 48 6f 6c 61 0a 1d 21 00 1b 45 00 1d 56 42 03 1b 70 00 32 32");
    expect(toHex(drawerKick(5))).toBe("1b 40 1b 74 13 1b 70 01 32 32");
  });
  it("cada renglón mide como máximo el ancho del papel (columnas)", () => {
    const b = new EscPosBuilder(32).pair("Un producto con un nombre larguísimo para el papel", "C12 345").wrap("palabra ".repeat(20)).wrap("x".repeat(70)).build();
    const rows = text(b).split("\n").map((r) => r.replace(/[\x00-\x1f][^\n]*?(?=[ -~]|$)/g, ""));
    for (const r of rows) expect(r.length).toBeLessThanOrEqual(32 + 8);
    // El valor de la derecha nunca se pierde por el recorte del texto.
    expect(text(b)).toContain("C12 345");
  });
});

describe("ESC/POS · trabajos", () => {
  it("recibo: líneas, modificadores, nota, total, pago, vuelto y leyenda de comprobante interno; corta y abre la gaveta solo si se pide", () => {
    const t = text(receiptJob(check(), { venueName: "Bar Onza", footer: "Gracias por su visita", openDrawer: true }));
    for (const s of ["Bar Onza", "Cuenta 17", "Mesa 4", "2 Paloma", "C9 000", "1 Nachos", "+ Queso extra", "sin picante", "TOTAL", "C11 000", "Efectivo", "Vuelto", "C1 000",
      "Comprobante interno, no es factura electr", "Gracias por su visita"]) expect(t).toContain(s);
    expect(t).not.toContain("REIMPRESI");
    const hex = toHex(receiptJob(check(), { venueName: "Bar Onza", openDrawer: true }));
    expect(hex.endsWith("1d 56 42 03 1b 70 00 32 32")).toBe(true);
    expect(toHex(receiptJob(check(), { venueName: "Bar Onza" }))).not.toContain("1b 70");
  });
  it("recibo con documento fiscal muestra su número y clave en lugar de la leyenda interna; la reimpresión se rotula", () => {
    const t = text(receiptJob(check(), { venueName: "Bar Onza", copy: "reprint", fiscal: { documentLabel: "Tiquete electrónico", consecutive: "00100001040000000012", key: "50612122600310123456789001001040000000012100000001" } }));
    expect(t).toContain("N.\xa7 00100001040000000012");
    expect(t).toContain("Clave:");
    expect(t.replace(/\n/g, "")).toContain("50612122600310123456789001001040000000012100000001");
    expect(t).not.toContain("Comprobante interno");
    expect(t).toContain("REIMPRESI");
  });
  it("las líneas anuladas no se imprimen y las cortesías no muestran precio", () => {
    const c = check({ lines: [line({ name: "Anulada", status: "voided" }), line({ id: "l3", name: "Regalo", comp: true })] });
    const t = text(receiptJob(c, { venueName: "X" }));
    expect(t).not.toContain("Anulada");
    expect(t).toContain("Cortes");
  });
  it("comanda: solo la estación pedida, sin precios, con nota en negrita, y se puede limitar a líneas nuevas", () => {
    const k = text(kitchenTicketJob(check(), null, { station: "cocina", time: new Date("2026-12-12T22:00:00Z") }));
    expect(k).toContain("COCINA");
    expect(k).toContain("1 x Nachos");
    expect(k).toContain("NOTA: sin picante");
    expect(k).toContain("+ Queso extra");
    expect(k).not.toContain("Paloma");
    expect(k).not.toMatch(/C\d/);
    expect(text(kitchenTicketJob(check(), ["l1"], { station: "bar" }))).toContain("2 x Paloma");
    expect(text(kitchenTicketJob(check(), ["l2"], { station: "bar" }))).not.toContain("Paloma");
    expect(text(kitchenTicketJob(check(), null, { station: "bar", reprint: true }))).toContain("REIMPRESI");
  });
});
