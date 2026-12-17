import { breakEven, costPerOrderMinor, type BreakEven, type BreakEvenInput } from "./economics";
import type { Comparison, ModeResult } from "./simulation";

/** Supuestos económicos del piloto. Son del dueño, no de Onza: se muestran como controles y nunca como resultado medido. */
export type Assumptions = {
  /** Margen de contribución sobre el ticket (0–1). */
  contributionMargin: number;
  /** Costo fijo mensual por bar (tiempo de barra, material impreso), en unidades menores. */
  fixedPerVenueMonthMinor: number;
  /** Costo fijo mensual extra del modo compartido (conciliar traspasos entre bares). */
  sharedExtraFixedMonthMinor: number;
};

export const DEFAULT_ASSUMPTIONS: Assumptions = {
  contributionMargin: 0.55,
  fixedPerVenueMonthMinor: 6_000_000,
  sharedExtraFixedMonthMinor: 2_500_000,
};

export type ModeEconomics = {
  mode: ModeResult["mode"];
  fullCostPerOrderMinor: number;
  costPctOfTicket: number;
  input: BreakEvenInput;
  breakEven: BreakEven;
};

export function evaluateMode(c: Comparison, m: ModeResult, a: Assumptions = DEFAULT_ASSUMPTIONS): ModeEconomics {
  const months = c.scenario.horizonDays / 30;
  const fixed = months * (c.scenario.venues.length * a.fixedPerVenueMonthMinor + (m.mode === "shared" ? a.sharedExtraFixedMonthMinor : 0));
  // El costo por pedido sale del modelo cerrado a partir de las tres cifras medidas en el libro.
  const cost = costPerOrderMinor(m.costModel);
  const input: BreakEvenInput = { ticketMinor: c.avgTicketMinor, contributionMargin: a.contributionMargin, costPerOrderMinor: cost, baselineVisits: m.ordersPerCustomer, members: m.customers, fixedCostMinor: fixed };
  return { mode: m.mode, fullCostPerOrderMinor: cost, costPctOfTicket: c.avgTicketMinor > 0 ? (cost / c.avgTicketMinor) * 100 : 0, input, breakEven: breakEven(input) };
}

export function evaluate(c: Comparison, a: Assumptions = DEFAULT_ASSUMPTIONS) {
  return { venue: evaluateMode(c, c.venue, a), shared: evaluateMode(c, c.shared, a) };
}
