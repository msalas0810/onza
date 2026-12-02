/**
 * Contador personal de drinks (ONZA Social). Es un registro AUTODECLARADO y separado de cualquier ranking:
 * dos fuentes (pedido ONZA y manual), sin tope comercial, sin transacciones ni cashback por los registros manuales.
 * El total se presenta siempre como «drinks registrados», no como medición verificada de consumo.
 */
import type { State } from "./store";
import { product, type Product } from "./data";

export type DrinkKind = "beer" | "wine" | "cocktail" | "shot" | "spirit" | "zero" | "other";
/** alcohol: true / false / null (otra bebida: sin clasificar). */
export const DRINK_KINDS: { id: DrinkKind; label: string; alcohol: boolean | null }[] = [
  { id: "beer", label: "Cerveza", alcohol: true }, { id: "wine", label: "Vino", alcohol: true }, { id: "cocktail", label: "Cóctel", alcohol: true },
  { id: "shot", label: "Shot", alcohol: true }, { id: "spirit", label: "Licor", alcohol: true }, { id: "zero", label: "Bebida sin alcohol", alcohol: false },
  { id: "other", label: "Otra bebida", alcohol: null },
];
export const kindLabel = (k: DrinkKind) => DRINK_KINDS.find((x) => x.id === k)?.label ?? "Bebida";
export const isDrinkKind = (k: string): k is DrinkKind => DRINK_KINDS.some((x) => x.id === k);
export const MAX_QTY = 9999; // solo un límite técnico, no comercial

export type DrinkLog = {
  id: string; user: string; source: "order" | "manual"; kind: DrinkKind; name: string; qty: number; barId?: string;
  at: string; // "YYYY-MM-DDTHH:MM" (hora local del usuario)
  orderId?: string; productId?: string; planId?: string; companions: string[]; photo?: string; note?: string;
  status: "active" | "voided"; excluded?: boolean;
};
export type ShareShow = { count: boolean; drink: boolean; place: boolean; photo: boolean; people: boolean; avatar: boolean };
export type DrinkShare = { id: string; user: string; date: string; as: "feed" | "story" | "card"; show: ShareShow; people: string[]; photo?: string; barId?: string };

const pad = (n: number) => String(n).padStart(2, "0");
export const dateStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const nowStamp = () => { const d = new Date(); return `${dateStr(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return dateStr(d); };
export const validStamp = (at: string) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at) && !Number.isNaN(Date.parse(at));
export const isFuture = (at: string) => at.slice(0, 10) > dateStr();
export const dayOf = (at: string) => at.slice(0, 10);
export const fmtDay = (iso: string) => {
  if (iso === dateStr()) return "Hoy";
  if (iso === daysAgo(1)) return "Ayer";
  const [y, m, d] = iso.split("-").map(Number);
  const wd = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"][new Date(y, m - 1, d).getDay()];
  return `${wd} ${d} ${["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"][m - 1]}`;
};
export const timeOf = (at: string) => { const [h, m] = at.slice(11).split(":").map(Number); return `${h % 12 || 12}:${pad(m)} ${h >= 12 ? "pm" : "am"}`; };

/** Tipo de registro de un producto del catálogo; null si no es una bebida (comida, etc.). */
export function kindOfProduct(p: Product): DrinkKind | null {
  if (p.drink === false) return null;
  if (!p.alcohol) return "zero";
  return ({ Cerveza: "beer", Vino: "wine", Shot: "shot" } as Record<string, DrinkKind>)[p.kind] ?? "cocktail";
}

/** Registros que cuentan: activos (no anulados por cancelación/devolución) y no excluidos por la persona. */
export const counts = (l: DrinkLog) => l.status === "active" && !l.excluded;
export const logsOf = (s: State, uid: string) => s.drinks.filter((l) => l.user === uid);
export type Totals = { total: number; order: number; manual: number; alcohol: number; zero: number; other: number; bars: string[]; byKind: Partial<Record<DrinkKind, number>> };
export function totalsFor(s: State, uid: string, opts: { date?: string; planId?: string } = {}): Totals {
  const t: Totals = { total: 0, order: 0, manual: 0, alcohol: 0, zero: 0, other: 0, bars: [], byKind: {} };
  for (const l of logsOf(s, uid)) {
    if (!counts(l) || (opts.date && dayOf(l.at) !== opts.date) || (opts.planId && l.planId !== opts.planId)) continue;
    t.total += l.qty;
    t[l.source] += l.qty;
    const a = DRINK_KINDS.find((k) => k.id === l.kind)!.alcohol;
    if (a === true) t.alcohol += l.qty; else if (a === false) t.zero += l.qty; else t.other += l.qty;
    t.byKind[l.kind] = (t.byKind[l.kind] ?? 0) + l.qty;
    if (l.barId && !t.bars.includes(l.barId)) t.bars.push(l.barId);
  }
  return t;
}
export const latestLog = (s: State, uid: string, date: string) => logsOf(s, uid).filter((l) => counts(l) && dayOf(l.at) === date).sort((a, b) => b.at.localeCompare(a.at))[0];
export function historyByDay(s: State, uid: string) {
  const days = new Map<string, DrinkLog[]>();
  for (const l of logsOf(s, uid).sort((a, b) => b.at.localeCompare(a.at))) days.set(dayOf(l.at), [...(days.get(dayOf(l.at)) ?? []), l]);
  return [...days.entries()].map(([date, logs]) => ({ date, logs, totals: totalsFor(s, uid, { date }) }));
}
/** Posibles duplicados: ya hay un registro de pedido ONZA ese día con el mismo tipo (y el mismo bar, si se indicó). */
export function duplicateCandidates(s: State, uid: string, d: { kind: DrinkKind; at: string; barId?: string }) {
  return logsOf(s, uid).filter((l) => l.source === "order" && counts(l) && l.kind === d.kind && dayOf(l.at) === dayOf(d.at) && (!d.barId || !l.barId || l.barId === d.barId));
}
/** Foto: ilustración del producto elegido (la maqueta no usa la cámara). */
export const photoUrl = (img: string) => `/demo-products/${img}.${img === "food" ? "svg" : "png"}`;
export const photoOf = (id?: string) => (id ? product(id)?.img : undefined);
