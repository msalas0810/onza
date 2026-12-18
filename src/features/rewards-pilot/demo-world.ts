import { DEFAULT_CONFIG, PILOT_VENUES } from "./catalog";
import { createRewardsLedger, type RewardsLedger } from "./ledger";
import type { EarnResult, PilotConfig, PoolMode, RedeemResult, RefundResult } from "./types";

/**
 * Mundo de demostración del prototipo del cliente: un cliente ficticio con tres compras ya hechas, un reloj propio y el MISMO motor del
 * piloto (ledger.ts). Todo ocurre en memoria del navegador; no hay base de datos, sesión ni pago. Se usa también en las pruebas.
 */
export const DEMO_CUSTOMER = "cli-demo";
export const DEMO_START = Date.parse("2026-12-17T20:00:00-06:00");
const DAY = 86_400_000;

export class DemoWorld {
  readonly clock = { t: DEMO_START };
  readonly ledger: RewardsLedger;
  private n = 0;
  private last: { orderId: string; eventId: string; venueId: string; paidMinor: number } | null = null;
  readonly log: string[] = [];

  constructor(readonly mode: PoolMode, config: Partial<PilotConfig> = {}) {
    this.ledger = createRewardsLedger({ ...DEFAULT_CONFIG, ...config, mode }, { now: () => new Date(this.clock.t) });
  }

  get now() {
    return new Date(this.clock.t);
  }

  /** Compra pagada en efectivo. `daysLater` mueve el reloj antes de registrarla (una compra pasada usa un número negativo en el sembrado). */
  async purchase(venueId: string, paidMinor: number, daysLater = 0): Promise<EarnResult> {
    this.clock.t += daysLater * DAY;
    this.n += 1;
    const ev = { type: "order.captured" as const, eventId: `ev-demo-${this.n}`, orderId: `ped-demo-${this.n}`, customerId: DEMO_CUSTOMER, venueId, paidMinor, occurredAt: this.now.toISOString() };
    this.last = { orderId: ev.orderId, eventId: ev.eventId, venueId, paidMinor };
    return this.ledger.applyEvent(ev);
  }

  /** Reenvía el último evento de compra tal cual, como haría un proveedor que reintenta: no debe abonar de nuevo. */
  async duplicateLast(): Promise<EarnResult | null> {
    if (!this.last) return null;
    return this.ledger.applyEvent({ type: "order.captured", eventId: this.last.eventId, orderId: this.last.orderId, customerId: DEMO_CUSTOMER, venueId: this.last.venueId, paidMinor: this.last.paidMinor, occurredAt: this.now.toISOString() });
  }

  /** Devolución parcial del último pedido (por defecto 30 %). */
  async refundLast(percent = 30): Promise<RefundResult | null> {
    if (!this.last) return null;
    this.n += 1;
    return this.ledger.applyEvent({ type: "order.refunded", eventId: `rf-demo-${this.n}`, orderId: this.last.orderId, refundedMinor: Math.round((this.last.paidMinor * percent) / 100 / 100) * 100, occurredAt: this.now.toISOString() });
  }

  lastOrder() {
    return this.last;
  }

  private key() {
    this.n += 1;
    return `canje-demo-${String(this.n).padStart(5, "0")}`;
  }

  async redeem(venueId: string, rewardId: string): Promise<RedeemResult> {
    return this.ledger.redeem({ idempotencyKey: this.key(), customerId: DEMO_CUSTOMER, venueId, rewardId });
  }

  /** Dos intentos de canje al mismo tiempo, desde dos teléfonos, con claves distintas. */
  async redeemTwice(venueId: string, rewardId: string): Promise<[RedeemResult, RedeemResult]> {
    return Promise.all([this.redeem(venueId, rewardId), this.redeem(venueId, rewardId)]);
  }

  /** Reintento del mismo canje (timeout en el teléfono): la misma clave devuelve el mismo cupón. */
  async redeemRetry(venueId: string, rewardId: string): Promise<[RedeemResult, RedeemResult]> {
    const idempotencyKey = this.key();
    const cmd = { idempotencyKey, customerId: DEMO_CUSTOMER, venueId, rewardId };
    return Promise.all([this.ledger.redeem(cmd), this.ledger.redeem(cmd)]);
  }

  advance(days: number) {
    this.clock.t += days * DAY;
  }
}

/** Historial inicial: tres compras antes de hoy. Por local no suma bono en Centro (primera allí); compartido sí. */
export async function createDemoWorld(mode: PoolMode): Promise<DemoWorld> {
  const w = new DemoWorld(mode);
  const [norte, centro] = [PILOT_VENUES[0].id, PILOT_VENUES[1].id];
  w.clock.t = DEMO_START - 20 * DAY;
  await w.purchase(norte, 1_200_000);
  await w.purchase(norte, 900_000, 11);
  await w.purchase(centro, 1_500_000, 4);
  w.clock.t = DEMO_START;
  return w;
}
