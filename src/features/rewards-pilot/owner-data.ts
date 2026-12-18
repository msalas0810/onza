import { DEFAULT_CONFIG, PILOT_REWARDS, PILOT_VENUES } from "./catalog";
import { costPerOrderMinor, type CostModel } from "./economics";
import { DEFAULT_ASSUMPTIONS, type Assumptions } from "./report";
import { compareModes, DEFAULT_SCENARIO, type ModeResult } from "./simulation";
import { POINT_MINOR, type PoolMode } from "./types";

/** Todo lo que el tablero del dueño necesita, ya calculado con el libro y listo para serializar (sin funciones ni clases). */
export type ModeSummary = {
  costModel: CostModel;
  customers: number;
  ordersPerCustomer: number;
  issuedPoints: number;
  bonusPoints: number;
  redeemedShare: number;
  breakage: number;
  redeemers: number;
  returnVoucherVisits: number;
  vouchers: { active: number; used: number; expired: number; canceled: number };
  committedCostMinor: number;
  incurredCostMinor: number;
  accruedLiabilityMinor: number;
  fullCostPerOrderMinor: number;
  costByFunder: { venue: number; sponsor: number; onza: number };
  perVenue: Record<string, { netCostMinor: number; borneMinor: number; settlementPaidMinor: number; settlementReceivedMinor: number }>;
  settlement: { fromVenueId: string; toVenueId: string; minor: number }[];
  unrecoveredPoints: number;
};

export type CrossExample = { rewardName: string; points: number; faceMinor: number; costMinor: number; settlementMinor: number; receiverNetMinor: number };

export type OwnerData = {
  horizonMonths: number;
  venues: { id: string; name: string }[];
  orders: number;
  avgTicketMinor: number;
  earnPercent: number;
  returnBonusPercent: number;
  returnWindowDays: number;
  pointsValidDays: number;
  settlementRatio: number;
  assumptions: Assumptions;
  modes: Record<PoolMode, ModeSummary>;
  /** Mismo escenario en modo compartido, con un patrocinador ficticio que financia el bono de regreso. */
  sponsored: { sponsorName: string; venueCostPerOrderMinor: number; sponsorCostPerOrderMinor: number; totalCostPerOrderMinor: number };
  cross: CrossExample;
};

const SPONSOR_NAME = "Aguas Claras (patrocinador ficticio)";

function summarize(m: ModeResult): ModeSummary {
  const r = m.report;
  return {
    costModel: m.costModel,
    customers: m.customers,
    ordersPerCustomer: m.ordersPerCustomer,
    issuedPoints: r.issuedPoints,
    bonusPoints: r.bonusPoints,
    redeemedShare: m.redeemedShare,
    breakage: m.breakage,
    redeemers: m.redeemers,
    returnVoucherVisits: m.returnVoucherVisits,
    vouchers: r.vouchers,
    committedCostMinor: r.committed.costMinor,
    incurredCostMinor: r.incurred.costMinor,
    accruedLiabilityMinor: m.accruedLiabilityMinor,
    fullCostPerOrderMinor: costPerOrderMinor(m.costModel),
    costByFunder: r.committed.costByFunder,
    perVenue: r.committed.perVenue,
    settlement: r.committed.settlement,
    unrecoveredPoints: r.unrecoveredPoints,
  };
}

/** Un canje entre bares con la limonada: el caso que más se pregunta («¿quién paga?»). Aritmética pura; una prueba lo cruza con el libro. */
export function crossExample(settlementRatio = DEFAULT_CONFIG.settlementRatio): CrossExample {
  const r = PILOT_REWARDS.find((x) => x.id === "r-limonada")!;
  const faceMinor = r.pointsCost * POINT_MINOR;
  const costMinor = Math.round(faceMinor * r.costRatio);
  const settlementMinor = Math.round(faceMinor * settlementRatio);
  return { rewardName: r.name, points: r.pointsCost, faceMinor, costMinor, settlementMinor, receiverNetMinor: costMinor - settlementMinor };
}

export async function buildOwnerData(): Promise<OwnerData> {
  const base = await compareModes(DEFAULT_SCENARIO);
  const sp = await compareModes({ ...DEFAULT_SCENARIO, config: { ...DEFAULT_SCENARIO.config, bonusFunder: "sponsor" } });
  // Misma base que el resto del tablero (con devengo): el costo total por pedido se reparte en la proporción del costo comprometido.
  const sponsored = sp.shared.report.committed;
  const totalPerOrder = costPerOrderMinor(sp.shared.costModel);
  const sponsorShare = sponsored.costMinor > 0 ? sponsored.costByFunder.sponsor / sponsored.costMinor : 0;
  return {
    horizonMonths: DEFAULT_SCENARIO.horizonDays / 30,
    venues: PILOT_VENUES.map((v) => ({ id: v.id, name: v.name })),
    orders: base.orders,
    avgTicketMinor: base.avgTicketMinor,
    earnPercent: DEFAULT_CONFIG.earnPercent,
    returnBonusPercent: DEFAULT_CONFIG.returnBonusPercent,
    returnWindowDays: DEFAULT_CONFIG.returnWindowDays,
    pointsValidDays: DEFAULT_CONFIG.pointsValidDays,
    settlementRatio: DEFAULT_CONFIG.settlementRatio,
    assumptions: DEFAULT_ASSUMPTIONS,
    modes: { venue: summarize(base.venue), shared: summarize(base.shared) },
    sponsored: { sponsorName: SPONSOR_NAME, venueCostPerOrderMinor: totalPerOrder * (1 - sponsorShare), sponsorCostPerOrderMinor: totalPerOrder * sponsorShare, totalCostPerOrderMinor: totalPerOrder },
    cross: crossExample(),
  };
}
