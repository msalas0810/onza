import { DEFAULT_CONFIG, PILOT_VENUES } from "./catalog";
import type { CostModel } from "./economics";
import { createRewardsLedger, type LedgerReport } from "./ledger";
import { POINT_MINOR, type OrderEvent, type PilotConfig, type PilotVenue, type PoolMode, type RewardCategory } from "./types";

/**
 * Simulación determinista con clientes FICTICIOS. Genera UNA secuencia de visitas, reembolsos y decisiones de canje con una semilla, y la
 * repite idéntica sobre un libro «por local» y otro «compartido»: la única diferencia entre los resultados es la regla del programa.
 * Los comportamientos (cuánto viaja cada cliente, con qué ganas canjea) son SUPUESTOS del escenario, no mediciones.
 */

export type Scenario = {
  seed: number;
  customers: number;
  horizonDays: number;
  venues: readonly PilotVenue[];
  /** Pesos del bar de origen de cada cliente. */
  homeWeights: readonly number[];
  /** Parte de los clientes que visita varios bares (el resto casi siempre va al mismo). */
  roamerShare: number;
  /** Probabilidad de que una visita de un viajero sea a otro bar distinto del suyo. */
  roamerAwayProb: number;
  /** Visitas por 30 días: mínimo y máximo (se sortea por cliente). */
  visitsPer30: readonly [number, number];
  /** Probabilidad de que un pedido tenga un reembolso parcial. */
  refundProb: number;
  /** Ganas de canjear: probabilidad por visita, por cliente entre estos dos valores, cuando ya alcanza para una recompensa. */
  redeemEager: readonly [number, number];
  config?: Partial<Omit<PilotConfig, "mode">>;
  /** Entrega cada evento de pedido dos veces, como haría un proveedor que reintenta. El resultado debe ser idéntico. */
  duplicateDelivery?: boolean;
};

export const DEFAULT_SCENARIO: Scenario = {
  seed: 20261217,
  customers: 240,
  horizonDays: 180,
  venues: PILOT_VENUES,
  homeWeights: [0.4, 0.35, 0.25],
  roamerShare: 0.45,
  roamerAwayProb: 0.5,
  visitsPer30: [1, 4],
  refundProb: 0.05,
  redeemEager: [0.3, 0.9],
};

/** Generador pseudoaleatorio con semilla (mulberry32): la misma semilla da siempre la misma noche. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DAY = 86_400_000;
const START = Date.parse("2026-12-01T00:00:00-06:00");
const CATEGORIES: readonly RewardCategory[] = ["food", "drink_na", "experience"];

type Step =
  | { at: number; kind: "visit"; customerId: string; venueId: string; orderId: string; paidMinor: number; draw: number; category: RewardCategory }
  | { at: number; kind: "refund"; orderId: string; refundedMinor: number; n: number };

export function buildSteps(s: Scenario): { steps: Step[]; paid: number } {
  const rand = rng(s.seed);
  const steps: Step[] = [];
  let paid = 0;
  let orderN = 0;
  for (let c = 0; c < s.customers; c += 1) {
    const customerId = `cli-${String(c + 1).padStart(3, "0")}`;
    let r = rand();
    let home = 0;
    for (let i = 0; i < s.homeWeights.length; i += 1) {
      r -= s.homeWeights[i];
      if (r <= 0) {
        home = i;
        break;
      }
    }
    const roamer = rand() < s.roamerShare;
    const rate = s.visitsPer30[0] + rand() * (s.visitsPer30[1] - s.visitsPer30[0]);
    const meanGap = (30 / rate) * DAY;
    const eager = s.redeemEager[0] + rand() * (s.redeemEager[1] - s.redeemEager[0]);
    const category = CATEGORIES[Math.floor(rand() * CATEGORIES.length)];
    let t = START + rand() * meanGap;
    while (t < START + s.horizonDays * DAY) {
      let v = home;
      if (roamer && rand() < s.roamerAwayProb) v = (home + 1 + Math.floor(rand() * (s.venues.length - 1))) % s.venues.length;
      const venue = s.venues[v];
      const paidMinor = Math.round((venue.avgTicketMinor * (0.6 + rand())) / 500) * 500;
      orderN += 1;
      const orderId = `ped-${String(orderN).padStart(5, "0")}`;
      const draw = rand() < eager ? 1 : 0;
      steps.push({ at: Math.round(t), kind: "visit", customerId, venueId: venue.id, orderId, paidMinor, draw, category });
      paid += paidMinor;
      if (rand() < s.refundProb) steps.push({ at: Math.round(t) + DAY, kind: "refund", orderId, refundedMinor: Math.round((paidMinor * (0.2 + rand() * 0.4)) / 100) * 100, n: orderN });
      t += meanGap * (0.5 + rand());
    }
  }
  steps.sort((a, b) => a.at - b.at || (a.kind === "visit" ? -1 : 1));
  return { steps, paid };
}

export type ModeResult = {
  mode: PoolMode;
  report: LedgerReport;
  /** Clientes con al menos un pedido en el horizonte. */
  customers: number;
  ordersPerCustomer: number;
  /** Fracción de lo emitido que se canjeó (cupones no anulados). */
  redeemedShare: number;
  /** Fuga: vencido ÷ (emitido − revertido). */
  breakage: number;
  /** Visitas en las que se usó un cupón que solo valía para una visita posterior (el empujón a volver). */
  returnVoucherVisits: number;
  /** Parte de los miembros que canjeó algo. */
  redeemers: number;
  /** Costo comprometido (todo cupón supuesto usado) por pedido, sin devengo. */
  committedCostPerOrderMinor: number;
  /** Costo de los cupones realmente usados, por pedido. */
  incurredCostPerOrderMinor: number;
  /** Puntos vigentes valorados al costo medio y a la tasa de canje observada: lo que ya se debe pero aún no se entrega. */
  accruedLiabilityMinor: number;
  /** Costo por pedido con devengo: la cifra conservadora para decidir. */
  fullCostPerOrderMinor: number;
  costModel: CostModel;
  /** Debe quedar vacío: la suma de asientos de cada cliente iguala el saldo de sus lotes. */
  conservationProblems: string[];
};

export type Comparison = { scenario: Scenario; orders: number; paidMinor: number; avgTicketMinor: number; venue: ModeResult; shared: ModeResult };

async function replay(mode: PoolMode, s: Scenario, steps: readonly Step[]): Promise<ModeResult> {
  const config: PilotConfig = { ...DEFAULT_CONFIG, ...s.config, mode };
  const clock = { t: START };
  const ledger = createRewardsLedger(config, { now: () => new Date(clock.t) });
  const eventSeq = { n: 0 };
  let returnVoucherVisits = 0;
  let redeemCounter = 0;
  const seen = new Set<string>();
  const deliver = async (ev: OrderEvent) => {
    await ledger.applyEvent(ev);
    if (s.duplicateDelivery) await ledger.applyEvent(ev);
  };
  for (const st of steps) {
    clock.t = st.at;
    if (st.kind === "refund") {
      await deliver({ type: "order.refunded", eventId: `rf-${(eventSeq.n += 1)}`, orderId: st.orderId, refundedMinor: st.refundedMinor, occurredAt: new Date(st.at).toISOString() });
      continue;
    }
    seen.add(st.customerId);
    await deliver({ type: "order.captured", eventId: `ev-${(eventSeq.n += 1)}`, orderId: st.orderId, customerId: st.customerId, venueId: st.venueId, paidMinor: st.paidMinor, occurredAt: new Date(st.at).toISOString() });
    // Primero usa un cupón guardado para este bar (uno por visita).
    const mine = ledger.vouchersOf(st.customerId).filter((v) => v.status === "active" && v.venueId === st.venueId);
    for (const v of mine) {
      const usable = Date.parse(v.usableFrom) <= clock.t;
      if (!usable) continue;
      const wasReturn = clock.t - Date.parse(v.issuedAt) >= 12 * 3_600_000;
      const used = await ledger.useVoucher({ voucherId: v.id, venueId: st.venueId });
      if (used.ok && !used.replayed) {
        if (wasReturn) returnVoucherVisits += 1;
        break;
      }
    }
    if (st.draw !== 1) continue;
    // Elige la recompensa más cara que alcanza, de su categoría preferida y disponible en este bar.
    const balance = ledger.balance(st.customerId, st.venueId);
    const pick = config.rewards
      .filter((r) => r.active && r.category === st.category && r.pointsCost <= balance && (!r.venueIds || r.venueIds.includes(st.venueId)))
      .sort((a, b) => b.pointsCost - a.pointsCost)[0];
    if (!pick) continue;
    redeemCounter += 1;
    const got = await ledger.redeem({ idempotencyKey: `canje-${String(redeemCounter).padStart(6, "0")}`, customerId: st.customerId, venueId: st.venueId, rewardId: pick.id });
    // Un cupón de uso inmediato se usa en la misma visita.
    if (got.ok && Date.parse(got.voucher.usableFrom) <= clock.t) await ledger.useVoucher({ voucherId: got.voucher.id, venueId: st.venueId });
  }
  clock.t = START + s.horizonDays * DAY;
  ledger.sweep(new Date(clock.t));
  const report = ledger.report();
  const orders = Math.max(report.orders, 1);
  const net = report.issuedPoints - report.reversedPoints;
  const settledShare = report.redeemedPoints + report.expiredPoints > 0 ? report.redeemedPoints / (report.redeemedPoints + report.expiredPoints) : 0;
  const costPerPoint = report.redeemedPoints > 0 ? report.committed.costMinor / report.redeemedPoints : 0;
  // Los puntos vigentes al cierre del horizonte (no vencidos) se devengan a la tasa de canje ya observada.
  const live = ledger.balanceTotal(new Date(clock.t));
  const accrued = Math.round(live * settledShare * costPerPoint);
  const redeemShareOfIssued = report.issuedPoints > 0 ? report.redeemedPoints / report.issuedPoints : 0;
  return {
    mode,
    report,
    customers: seen.size,
    ordersPerCustomer: report.orders / Math.max(seen.size, 1),
    redeemedShare: redeemShareOfIssued,
    breakage: net > 0 ? report.expiredPoints / net : 0,
    returnVoucherVisits,
    redeemers: report.customersRedeemed,
    committedCostPerOrderMinor: report.committed.costMinor / orders,
    incurredCostPerOrderMinor: report.incurred.costMinor / orders,
    accruedLiabilityMinor: accrued,
    fullCostPerOrderMinor: (report.committed.costMinor + accrued) / orders,
    conservationProblems: ledger.conservationProblems(),
    costModel: {
      pointsPerOrder: report.issuedPoints / orders,
      redeemShare: report.issuedPoints > 0 ? (report.redeemedPoints + live * settledShare) / report.issuedPoints : 0,
      costMinorPerRedeemedPoint: costPerPoint,
    },
  };
}

export async function compareModes(s: Scenario = DEFAULT_SCENARIO): Promise<Comparison> {
  const { steps, paid } = buildSteps(s);
  const visits = steps.filter((x) => x.kind === "visit").length;
  const [venue, shared] = [await replay("venue", s, steps), await replay("shared", s, steps)];
  return { scenario: s, orders: visits, paidMinor: paid, avgTicketMinor: visits > 0 ? paid / visits : 0, venue, shared };
}

export { POINT_MINOR };
