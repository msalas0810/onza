import { POINT_MINOR } from "./types";

/**
 * Economía unitaria del piloto, en forma cerrada y sin azar. Las tres cifras del costo por pedido salen del libro (simulation.ts) y las
 * pruebas comprueban que este modelo reproduce el costo medido; los controles del dueño solo mueven supuestos.
 *
 *   costo por pedido = puntos por pedido × parte que se canjea × costo real por punto canjeado
 *   visitas de equilibrio por miembro = (visitas base × costo por pedido + fijo por miembro) ÷ (margen por visita − costo por pedido)
 *
 * El costo de las visitas BASE cuenta completo: son clientes que habrían venido igual y ahora se llevan una recompensa.
 */

export type CostModel = {
  /** Puntos que emite un pedido en promedio (base + bono de regreso). */
  pointsPerOrder: number;
  /** Fracción de lo emitido que termina canjeada (1 − fuga). Incluye lo vigente que se espera canjear (devengo). */
  redeemShare: number;
  /** Costo real de producto por punto canjeado, en unidades menores (₡1 de valor nominal = 100). */
  costMinorPerRedeemedPoint: number;
};

export const costPerOrderMinor = (m: CostModel) => m.pointsPerOrder * m.redeemShare * m.costMinorPerRedeemedPoint;

/** Escala el modelo si el local cambia el % de acumulación; supone que la parte canjeada y el mix de recompensas no cambian. */
export const withEarnPercent = (m: CostModel, fromPercent: number, toPercent: number): CostModel => ({
  ...m,
  pointsPerOrder: fromPercent > 0 ? (m.pointsPerOrder * toPercent) / fromPercent : 0,
});

export type BreakEvenInput = {
  /** Ticket medio pagado en efectivo, en unidades menores. */
  ticketMinor: number;
  /** Margen de contribución sobre el ticket (0–1), antes del costo del programa. Es un supuesto del local, no un dato de Onza. */
  contributionMargin: number;
  costPerOrderMinor: number;
  /** Visitas por miembro y por período SIN programa. */
  baselineVisits: number;
  members: number;
  /** Costo fijo del período (tiempo de barra, material), en unidades menores. */
  fixedCostMinor: number;
};

export type BreakEven =
  | {
      viable: true;
      marginPerVisitMinor: number;
      netMarginPerExtraVisitMinor: number;
      programCostMinor: number;
      /** Visitas adicionales por miembro y por período que dejan el programa en cero. */
      extraVisitsPerMember: number;
      extraVisitsTotal: number;
      /** Aumento relativo de visitas respecto a la base. */
      upliftPct: number;
    }
  | { viable: false; reason: "NO_MARGIN_AFTER_REWARD"; marginPerVisitMinor: number; netMarginPerExtraVisitMinor: number };

export function breakEven(i: BreakEvenInput): BreakEven {
  const marginPerVisitMinor = i.ticketMinor * i.contributionMargin;
  const net = marginPerVisitMinor - i.costPerOrderMinor;
  if (net <= 0) return { viable: false, reason: "NO_MARGIN_AFTER_REWARD", marginPerVisitMinor, netMarginPerExtraVisitMinor: net };
  const members = Math.max(i.members, 1);
  const baseCostPerMember = i.baselineVisits * i.costPerOrderMinor + i.fixedCostMinor / members;
  const extraVisitsPerMember = baseCostPerMember / net;
  return {
    viable: true,
    marginPerVisitMinor,
    netMarginPerExtraVisitMinor: net,
    programCostMinor: baseCostPerMember * members,
    extraVisitsPerMember,
    extraVisitsTotal: extraVisitsPerMember * members,
    upliftPct: i.baselineVisits > 0 ? (extraVisitsPerMember / i.baselineVisits) * 100 : Infinity,
  };
}

/** Resultado del programa para un nivel de visitas adicionales observado (para el tablero del dueño: «¿ya se pagó?»). */
export function programReturn(i: BreakEvenInput, extraVisitsPerMember: number) {
  const members = Math.max(i.members, 1);
  const visits = i.baselineVisits + extraVisitsPerMember;
  const gain = extraVisitsPerMember * members * i.ticketMinor * i.contributionMargin;
  const cost = visits * members * i.costPerOrderMinor + i.fixedCostMinor;
  return { gainMinor: gain, costMinor: cost, netMinor: gain - cost, roi: cost > 0 ? (gain - cost) / cost : 0 };
}

/** Valor nominal de un canje en unidades menores. */
export const faceMinor = (points: number) => points * POINT_MINOR;
