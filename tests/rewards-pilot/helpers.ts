import { DEFAULT_CONFIG } from "@/features/rewards-pilot/catalog";
import { createRewardsLedger, type LedgerDeps } from "@/features/rewards-pilot/ledger";
import type { OrderCaptured, OrderRefunded, PilotConfig, PoolMode } from "@/features/rewards-pilot/types";

export const T0 = Date.parse("2026-12-01T18:00:00-06:00");
export const DAY = 86_400_000;
export const HOUR = 3_600_000;

export function clock(start = T0) {
  const state = { t: start };
  return { state, now: () => new Date(state.t), advance: (ms: number) => void (state.t += ms) };
}

export function make(mode: PoolMode, overrides: Partial<PilotConfig> = {}, deps: LedgerDeps = {}) {
  const c = clock();
  const config: PilotConfig = { ...DEFAULT_CONFIG, mode, ...overrides };
  const ledger = createRewardsLedger(config, { now: c.now, ...deps });
  return { ledger, clock: c, config };
}

let n = 0;
export const captured = (o: Partial<OrderCaptured> & { at?: number } = {}): OrderCaptured => {
  n += 1;
  return {
    type: "order.captured",
    eventId: `ev-${n}`,
    orderId: `ord-${n}`,
    customerId: "c1",
    venueId: "v-norte",
    paidMinor: 1_000_000,
    occurredAt: new Date(o.at ?? T0).toISOString(),
    ...o,
  };
};
export const refunded = (orderId: string, refundedMinor: number, o: Partial<OrderRefunded> & { at?: number } = {}): OrderRefunded => {
  n += 1;
  return { type: "order.refunded", eventId: `rf-${n}`, orderId, refundedMinor, occurredAt: new Date(o.at ?? T0).toISOString(), ...o };
};
