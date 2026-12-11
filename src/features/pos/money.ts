/**
 * Cálculos de caja que la pantalla necesita ANTES de llamar al servidor (sugerir montos, vuelto, partes iguales).
 * Nunca deciden un cobro: el total, el saldo y el vuelto definitivos los calcula la base (`pos_check_pay`).
 * Montos en unidades menores (céntimos), como en la base. La caja trabaja en colones enteros.
 */
export const MINOR_PER_COLON = 100;

/** «4 500» o «4500,00» escrito por una persona → unidades menores. Devuelve null si no es un monto válido. */
export function parseColones(text: string): number | null {
  const clean = text.replace(/[₡\s]/g, "").replace(/\./g, "").replace(",", ".");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * MINOR_PER_COLON);
}

/** Reparte `total` en `parts` montos enteros que suman exactamente `total` (el resto, de a una unidad, a las primeras). */
export function splitEven(total: number, parts: number): number[] {
  if (!Number.isInteger(total) || total < 0 || !Number.isInteger(parts) || parts < 1 || parts > 50) throw new Error("INVALID_INPUT");
  const base = Math.floor(total / parts);
  const rest = total - base * parts;
  return Array.from({ length: parts }, (_, i) => base + (i < rest ? 1 : 0));
}

/** Reparte en colones enteros (sin céntimos sueltos): útil para dividir una cuenta entre personas que pagan en efectivo. */
export function splitEvenColones(total: number, parts: number): number[] {
  const colones = splitEven(Math.floor(total / MINOR_PER_COLON), parts).map((c) => c * MINOR_PER_COLON);
  colones[0] += total - colones.reduce((a, b) => a + b, 0);
  return colones;
}

/** Vuelto de un pago en efectivo. null si lo entregado no alcanza. */
export function changeFor(tendered: number, amount: number, tip = 0): number | null {
  const change = tendered - amount - tip;
  return change >= 0 ? change : null;
}

/** Billetes sugeridos para cobrar en efectivo: exacto y los redondeos hacia arriba más comunes (₡1 000, ₡5 000, ₡10 000, ₡20 000). */
export function cashSuggestions(due: number): number[] {
  const out = new Set<number>([due]);
  for (const step of [1000, 5000, 10000, 20000].map((c) => c * MINOR_PER_COLON)) out.add(Math.ceil(due / step) * step);
  return [...out].filter((v) => v >= due).sort((a, b) => a - b).slice(0, 5);
}

/** Propina sugerida en porcentaje del total, redondeada a colones. */
export const tipFor = (total: number, percent: number) => Math.round((total * percent) / 100 / MINOR_PER_COLON) * MINOR_PER_COLON;

/** Conteo de la gaveta por denominación (colones) → unidades menores. */
export const CRC_DENOMINATIONS = [20000, 10000, 5000, 2000, 1000, 500, 100, 50, 25, 10, 5] as const;
export function countDrawer(counts: Partial<Record<number, number>>): number {
  return CRC_DENOMINATIONS.reduce((sum, d) => sum + d * MINOR_PER_COLON * Math.max(0, Math.trunc(counts[d] ?? 0)), 0);
}
