import { z } from "zod";

/**
 * Contrato del piloto de recompensas (PROPUESTO a Backend; ver docs/negocio/recompensas-piloto.md).
 * Dominio en inglés, interfaz en español. Dinero en unidades menores (100 = ₡1). 1 punto = ₡1 de valor nominal = 100 unidades menores,
 * igual que el libro de fidelización vigente (migración 028), para que el piloto no cambie la unidad de cuenta.
 */
export const POINT_MINOR = 100;

/** `venue`: los puntos solo se canjean donde se ganaron. `shared`: se ganan y se canjean en cualquier bar de la red del piloto. */
export type PoolMode = "venue" | "shared";
export type Funder = "venue" | "sponsor" | "onza";
export type RewardCategory = "food" | "experience" | "drink_na";

export type Reward = {
  id: string;
  category: RewardCategory;
  name: string;
  description: string;
  /** Costo en puntos para el cliente. */
  pointsCost: number;
  /** Costo real para quien lo entrega, como fracción del valor nominal (puntos × ₡1). Se mide contra el costo de producto, no el precio de menú. */
  costRatio: number;
  /** Días que el cupón vale después de canjearlo. Un plazo corto empuja a volver. */
  voucherValidDays: number;
  /** Si el cupón solo se puede usar en una visita posterior (no el mismo día del canje). */
  returnOnly: boolean;
  /** Invariante del piloto: ninguna recompensa contiene alcohol. Es un literal para que el tipo lo impida. */
  alcohol: false;
  /** `null` = disponible en todos los bares del piloto. */
  venueIds: readonly string[] | null;
  active: boolean;
};

export type PilotVenue = { id: string; name: string; avgTicketMinor: number };

export type PilotConfig = {
  mode: PoolMode;
  /** % del importe pagado en efectivo que se convierte en puntos. */
  earnPercent: number;
  /** % extra sobre los puntos base si el cliente vuelve dentro de `returnWindowDays` de su compra anterior. */
  returnBonusPercent: number;
  returnWindowDays: number;
  /** Quién financia el bono de regreso (por defecto el local). */
  bonusFunder: Funder;
  pointsValidDays: number;
  /** Modo compartido: fracción del valor nominal que el emisor paga al local donde se canjea. */
  settlementRatio: number;
  rewards: readonly Reward[];
};

// --- Eventos de entrada (los envía Pedidos y Pagos; el piloto no cobra ni toca el monto) -----------------------------------------

const id = z.string().min(1).max(80);
const when = z.iso.datetime({ offset: true });

export const orderCapturedSchema = z.object({
  type: z.literal("order.captured"),
  eventId: id,
  orderId: id,
  customerId: id,
  venueId: id,
  /** Efectivo realmente capturado, sin invitados (los invitados nunca ganan puntos). */
  paidMinor: z.number().int().positive().max(1_000_000_000),
  occurredAt: when,
});
export const orderRefundedSchema = z.object({
  type: z.literal("order.refunded"),
  eventId: id,
  orderId: id,
  /** Monto de ESTE reembolso (no acumulado). Varios parciales se suman. */
  refundedMinor: z.number().int().positive().max(1_000_000_000),
  occurredAt: when,
});
export const orderEventSchema = z.discriminatedUnion("type", [orderCapturedSchema, orderRefundedSchema]);
export type OrderCaptured = z.infer<typeof orderCapturedSchema>;
export type OrderRefunded = z.infer<typeof orderRefundedSchema>;
export type OrderEvent = z.infer<typeof orderEventSchema>;

// --- Comandos (los envía el cliente o la barra por una ruta con sesión) ----------------------------------------------------------

export const redeemCommandSchema = z.object({
  /** Obligatoria: el reintento de un timeout debe devolver el mismo cupón, nunca otro. */
  idempotencyKey: z.string().min(8).max(80),
  customerId: id,
  venueId: id,
  rewardId: id,
});
export type RedeemCommand = z.infer<typeof redeemCommandSchema>;

export const voucherCommandSchema = z.object({ voucherId: id, venueId: id });
export type VoucherCommand = z.infer<typeof voucherCommandSchema>;

// --- Resultados ---------------------------------------------------------------------------------------------------------------------

export type ErrorCode =
  | "INVALID_INPUT"
  | "ORDER_NOT_FOUND"
  | "REFUND_EXCEEDS_PAID"
  | "REWARD_UNAVAILABLE"
  | "INSUFFICIENT_POINTS"
  | "IDEMPOTENCY_CONFLICT"
  | "VOUCHER_NOT_FOUND"
  | "VOUCHER_WRONG_VENUE"
  | "VOUCHER_EXPIRED"
  | "VOUCHER_NOT_ACTIVE";

export type Failure = { ok: false; code: ErrorCode };

export type EarnResult =
  | { ok: true; replayed: boolean; duplicateOrder: boolean; basePoints: number; bonusPoints: number }
  | Failure;
export type RefundResult =
  | { ok: true; replayed: boolean; reversedPoints: number; unrecoveredPoints: number }
  | Failure;

export type VoucherStatus = "active" | "used" | "canceled" | "expired";
export type Voucher = {
  id: string;
  /** Código opaco para mostrar o codificar en un QR: sin datos personales ni de pago. */
  code: string;
  customerId: string;
  venueId: string;
  rewardId: string;
  status: VoucherStatus;
  issuedAt: string;
  expiresAt: string;
  /** Visita desde la cual se puede usar (cupones `returnOnly`). */
  usableFrom: string;
};

export type FundingLine = {
  funder: Funder;
  /** Bar que paga cuando `funder` es `venue`. */
  payerVenueId: string | null;
  /** Bar que entrega la recompensa y soporta el costo físico. */
  receiverVenueId: string;
  points: number;
  /** Lo que `payer` le reconoce al local que entrega (en `venue` y mismo bar, es su propio costo y no hay traspaso). */
  settlementMinor: number;
  /** Costo real de producto de esta porción. */
  costMinor: number;
};

export type RedeemResult =
  | { ok: true; replayed: boolean; voucher: Voucher; pointsSpent: number; funding: readonly FundingLine[] }
  | Failure;
export type VoucherResult = { ok: true; replayed: boolean; voucher: Voucher; restoredPoints?: number } | Failure;
