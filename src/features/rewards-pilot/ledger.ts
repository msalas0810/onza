import {
  orderEventSchema,
  POINT_MINOR,
  redeemCommandSchema,
  voucherCommandSchema,
  type EarnResult,
  type Funder,
  type FundingLine,
  type OrderCaptured,
  type OrderEvent,
  type OrderRefunded,
  type PilotConfig,
  type RedeemResult,
  type RefundResult,
  type Voucher,
  type VoucherResult,
} from "./types";

/**
 * Motor del libro de recompensas del piloto, en memoria y sin dependencias. Es el MODELO DE REFERENCIA de lo que Backend debe
 * implementar en SQL (docs/negocio/recompensas-piloto.md): mismos asientos, mismas reglas, mismos códigos de error. Las pruebas de
 * eventos duplicados, devolución parcial y canje simultáneo corren contra este motor; el contrato real tendrá que pasar las mismas.
 *
 * Reglas (todas verificadas en tests/rewards-pilot):
 *  - Un abono por pedido (`orderId`) y un evento se procesa una sola vez (`eventId`): repetirlo devuelve el resultado original.
 *  - Reembolso parcial: se revierte la fracción proporcional de los puntos del pedido, redondeando hacia arriba (a favor del local),
 *    solo sobre lo no gastado; lo ya gastado queda como `unrecoveredPoints` visible, no se cobra al cliente.
 *  - Canje: serializado por cliente (equivale a `SELECT … FOR UPDATE` sobre su cuenta) e idempotente por clave.
 *  - FIFO por vencimiento: se gastan primero los puntos que vencen antes.
 *  - Puntos asientos append-only: la suma de asientos de un cliente siempre iguala la suma de saldos de sus lotes.
 */

const DAY = 86_400_000;
const HOUR = 3_600_000;
/** Dos compras separadas por menos de esto no cuentan como «volver» (evita partir una cuenta para cobrar el bono) ni liberan un cupón `returnOnly`. */
export const MIN_RETURN_GAP_MS = 12 * HOUR;
/** Un cupón cancelado devuelve los puntos con al menos esta vigencia. */
const RESTORE_MIN_DAYS = 7;

type Lot = {
  id: string;
  orderId: string | null;
  customerId: string;
  issuerVenueId: string;
  funder: Funder;
  kind: "base" | "bonus" | "restore";
  points: number;
  remaining: number;
  /** Cuánto ya debería estar revertido por reembolsos (objetivo acumulado); lo realmente revertido es `reversed`. */
  reverseTarget: number;
  reversed: number;
  expiresAt: number;
  seq: number;
};

type Entry = {
  seq: number;
  kind: "earn" | "reversal" | "expire" | "redeem" | "restore";
  customerId: string;
  venueId: string;
  lotId: string;
  orderId: string | null;
  points: number;
  at: number;
  ref: string;
};

type OrderRec = {
  orderId: string;
  customerId: string;
  venueId: string;
  paidMinor: number;
  occurredAt: number;
  refundedMinor: number;
  lotIds: string[];
  unrecoveredPoints: number;
  earn: { basePoints: number; bonusPoints: number };
};

type Slice = { lotId: string; points: number; issuerVenueId: string; funder: Funder };
type Redemption = {
  id: string;
  customerId: string;
  venueId: string;
  rewardId: string;
  points: number;
  slices: Slice[];
  funding: FundingLine[];
  voided: boolean;
  voucherId: string;
};

type Stored = { fingerprint: string; result: Extract<RedeemResult, { ok: true }> };

/** Exclusión mutua por clave. Cada llamada espera a la anterior de la misma clave: el equivalente a bloquear la fila de la cuenta. */
export class KeyedLock {
  private tails = new Map<string, Promise<unknown>>();
  run<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.tails.get(key) ?? Promise.resolve();
    const next = prev.then(fn, fn);
    const tail = next.catch(() => undefined);
    this.tails.set(key, tail);
    void tail.then(() => {
      if (this.tails.get(key) === tail) this.tails.delete(key);
    });
    return next;
  }
}

/** Sin exclusión: solo para demostrar en las pruebas que, sin bloqueo, dos canjes simultáneos gastan dos veces el mismo saldo. */
export class NoLock {
  run<T>(_key: string, fn: () => Promise<T>): Promise<T> {
    return fn();
  }
}

export type LedgerDeps = {
  now?: () => Date;
  lock?: { run<T>(key: string, fn: () => Promise<T>): Promise<T> };
  /** Escritura asíncrona (la base de datos real). Entre decidir y escribir hay un `await`: ahí aparece la carrera si no hay bloqueo. */
  persist?: () => Promise<void>;
};

export type CostBlock = {
  costMinor: number;
  costByFunder: Record<Funder, number>;
  perVenue: Record<string, { netCostMinor: number; borneMinor: number; settlementPaidMinor: number; settlementReceivedMinor: number }>;
  settlement: { fromVenueId: string; toVenueId: string; minor: number }[];
};

export type LedgerReport = {
  mode: PilotConfig["mode"];
  orders: number;
  issuedPoints: number;
  basePoints: number;
  bonusPoints: number;
  reversedPoints: number;
  unrecoveredPoints: number;
  redeemedPoints: number;
  restoredPoints: number;
  expiredPoints: number;
  outstandingPoints: number;
  redemptions: number;
  vouchers: { active: number; used: number; expired: number; canceled: number };
  customersRedeemed: number;
  /** Todo canje no anulado: cota superior del costo (asume que cada cupón se usa). */
  committed: CostBlock;
  /** Solo cupones usados: el costo y el traspaso que realmente ocurrieron. */
  incurred: CostBlock;
};

const emptyBlock = (): CostBlock => ({ costMinor: 0, costByFunder: { venue: 0, sponsor: 0, onza: 0 }, perVenue: {}, settlement: [] });

/** Código corto y opaco para el cupón. En producción lo genera Backend con aleatoriedad criptográfica; acá es determinista para las pruebas. */
function voucherCode(seq: number): string {
  let h = 2166136261 ^ seq;
  for (let i = 0; i < 4; i += 1) h = Math.imul(h ^ (h >>> 13), 16777619) >>> 0;
  return `RW-${h.toString(36).toUpperCase().padStart(6, "0").slice(0, 6)}`;
}

export class RewardsLedger {
  private readonly now: () => Date;
  private readonly lock: NonNullable<LedgerDeps["lock"]>;
  private readonly persist: () => Promise<void>;
  private seq = 0;
  private readonly lots = new Map<string, Lot>();
  private readonly entries: Entry[] = [];
  private readonly orders = new Map<string, OrderRec>();
  private readonly events = new Map<string, EarnResult | RefundResult>();
  private readonly idem = new Map<string, Stored>();
  private readonly vouchers = new Map<string, Voucher>();
  private readonly redemptions = new Map<string, Redemption>();
  private readonly rewardById: Map<string, PilotConfig["rewards"][number]>;

  constructor(readonly config: PilotConfig, deps: LedgerDeps = {}) {
    this.now = deps.now ?? (() => new Date());
    this.lock = deps.lock ?? new KeyedLock();
    this.persist = deps.persist ?? (async () => undefined);
    this.rewardById = new Map(config.rewards.map((r) => [r.id, r]));
  }

  // --- Entrada de eventos de Pedidos y Pagos ---------------------------------------------------------------------------------------

  applyEvent(raw: OrderCaptured): Promise<EarnResult>;
  applyEvent(raw: OrderRefunded): Promise<RefundResult>;
  applyEvent(raw: OrderEvent): Promise<EarnResult | RefundResult>;
  async applyEvent(raw: OrderEvent): Promise<EarnResult | RefundResult> {
    const parsed = orderEventSchema.safeParse(raw);
    if (!parsed.success) return { ok: false, code: "INVALID_INPUT" };
    const event = parsed.data;
    const customerId = event.type === "order.captured" ? event.customerId : this.orders.get(event.orderId)?.customerId;
    if (!customerId) return { ok: false, code: "ORDER_NOT_FOUND" };
    return this.lock.run(customerId, (): Promise<EarnResult | RefundResult> => (event.type === "order.captured" ? this.earn(event) : this.refund(event)));
  }

  private async earn(e: OrderCaptured): Promise<EarnResult> {
    const seen = this.events.get(e.eventId);
    if (seen) return { ...(seen as Extract<EarnResult, { ok: true }>), replayed: true };
    const existing = this.orders.get(e.orderId);
    if (existing) {
      const dup: EarnResult = { ok: true, replayed: true, duplicateOrder: true, ...existing.earn };
      this.events.set(e.eventId, dup);
      return dup;
    }
    const at = Date.parse(e.occurredAt);
    const base = Math.floor(((e.paidMinor / POINT_MINOR) * this.config.earnPercent) / 100);
    const bonus = this.isReturn(e.customerId, e.venueId, at) ? Math.floor((base * this.config.returnBonusPercent) / 100) : 0;
    await this.persist();
    const rec: OrderRec = { orderId: e.orderId, customerId: e.customerId, venueId: e.venueId, paidMinor: e.paidMinor, occurredAt: at, refundedMinor: 0, lotIds: [], unrecoveredPoints: 0, earn: { basePoints: base, bonusPoints: bonus } };
    this.orders.set(e.orderId, rec);
    const expiresAt = at + this.config.pointsValidDays * DAY;
    if (base > 0) rec.lotIds.push(this.addLot({ orderId: e.orderId, customerId: e.customerId, issuerVenueId: e.venueId, funder: "venue", kind: "base", points: base, expiresAt }, e.venueId, at, e.eventId));
    if (bonus > 0) rec.lotIds.push(this.addLot({ orderId: e.orderId, customerId: e.customerId, issuerVenueId: e.venueId, funder: this.config.bonusFunder, kind: "bonus", points: bonus, expiresAt }, e.venueId, at, e.eventId));
    const result: EarnResult = { ok: true, replayed: false, duplicateOrder: false, basePoints: base, bonusPoints: bonus };
    this.events.set(e.eventId, result);
    return result;
  }

  /** ¿Es una vuelta? Hay una compra previa válida (no reembolsada por completo) entre 12 horas y la ventana de regreso. */
  private isReturn(customerId: string, venueId: string, at: number): boolean {
    const window = this.config.returnWindowDays * DAY;
    let last = -Infinity;
    for (const o of this.orders.values()) {
      if (o.customerId !== customerId || o.refundedMinor >= o.paidMinor || o.occurredAt >= at) continue;
      if (this.config.mode === "venue" && o.venueId !== venueId) continue;
      last = Math.max(last, o.occurredAt);
    }
    const gap = at - last;
    return Number.isFinite(gap) && gap >= MIN_RETURN_GAP_MS && gap <= window;
  }

  private async refund(e: OrderRefunded): Promise<RefundResult> {
    const seen = this.events.get(e.eventId);
    if (seen) return { ...(seen as Extract<RefundResult, { ok: true }>), replayed: true };
    const order = this.orders.get(e.orderId);
    if (!order) return { ok: false, code: "ORDER_NOT_FOUND" };
    const cumulative = order.refundedMinor + e.refundedMinor;
    if (cumulative > order.paidMinor) return { ok: false, code: "REFUND_EXCEEDS_PAID" };
    await this.persist();
    const at = Date.parse(e.occurredAt);
    let reversedPoints = 0;
    let unrecovered = 0;
    for (const lotId of order.lotIds) {
      const lot = this.lots.get(lotId)!;
      const target = Math.min(lot.points, Math.ceil((lot.points * cumulative) / order.paidMinor));
      const delta = target - lot.reverseTarget;
      if (delta <= 0) continue;
      lot.reverseTarget = target;
      const take = Math.min(delta, lot.remaining);
      if (take > 0) {
        lot.remaining -= take;
        lot.reversed += take;
        this.entry("reversal", lot, -take, at, e.eventId);
        reversedPoints += take;
      }
      unrecovered += delta - take;
    }
    order.refundedMinor = cumulative;
    order.unrecoveredPoints += unrecovered;
    const result: RefundResult = { ok: true, replayed: false, reversedPoints, unrecoveredPoints: unrecovered };
    this.events.set(e.eventId, result);
    return result;
  }

  // --- Canje -------------------------------------------------------------------------------------------------------------------------

  async redeem(raw: { idempotencyKey: string; customerId: string; venueId: string; rewardId: string }): Promise<RedeemResult> {
    const parsed = redeemCommandSchema.safeParse(raw);
    if (!parsed.success) return { ok: false, code: "INVALID_INPUT" };
    const cmd = parsed.data;
    return this.lock.run(cmd.customerId, async () => {
      const key = `${cmd.customerId}:${cmd.idempotencyKey}`;
      const fingerprint = `${cmd.venueId}|${cmd.rewardId}`;
      const prior = this.idem.get(key);
      if (prior) return prior.fingerprint === fingerprint ? { ...prior.result, replayed: true } : ({ ok: false, code: "IDEMPOTENCY_CONFLICT" } as const);
      const reward = this.rewardById.get(cmd.rewardId);
      if (!reward || !reward.active || (reward.venueIds && !reward.venueIds.includes(cmd.venueId))) return { ok: false, code: "REWARD_UNAVAILABLE" } as const;
      const now = this.now().getTime();
      this.expireCustomer(cmd.customerId, now);
      const usable = this.usableLots(cmd.customerId, cmd.venueId, now);
      if (usable.reduce((a, l) => a + l.remaining, 0) < reward.pointsCost) return { ok: false, code: "INSUFFICIENT_POINTS" } as const;
      await this.persist();

      let left = reward.pointsCost;
      const slices: Slice[] = [];
      const seq = this.nextSeq();
      const redemptionId = `red-${seq}`;
      for (const lot of usable) {
        if (left === 0) break;
        const take = Math.min(lot.remaining, left);
        lot.remaining -= take;
        left -= take;
        slices.push({ lotId: lot.id, points: take, issuerVenueId: lot.issuerVenueId, funder: lot.funder });
        this.entry("redeem", lot, -take, now, redemptionId, cmd.venueId);
      }
      const funding = this.fundingFor(slices, cmd.venueId, reward.costRatio);
      const voucher: Voucher = {
        id: `vch-${seq}`,
        code: voucherCode(seq),
        customerId: cmd.customerId,
        venueId: cmd.venueId,
        rewardId: reward.id,
        status: "active",
        issuedAt: new Date(now).toISOString(),
        expiresAt: new Date(now + reward.voucherValidDays * DAY).toISOString(),
        usableFrom: new Date(reward.returnOnly ? now + MIN_RETURN_GAP_MS : now).toISOString(),
      };
      this.vouchers.set(voucher.id, voucher);
      this.redemptions.set(voucher.id, { id: redemptionId, customerId: cmd.customerId, venueId: cmd.venueId, rewardId: reward.id, points: reward.pointsCost, slices, funding, voided: false, voucherId: voucher.id });
      const result: Extract<RedeemResult, { ok: true }> = { ok: true, replayed: false, voucher: { ...voucher }, pointsSpent: reward.pointsCost, funding };
      this.idem.set(key, { fingerprint, result });
      return result;
    });
  }

  /** Quién financia cada porción: el emisor del punto (o el patrocinador/Onza) le reconoce al local que entrega. */
  private fundingFor(slices: readonly Slice[], receiverVenueId: string, costRatio: number): FundingLine[] {
    const lines = new Map<string, FundingLine>();
    for (const s of slices) {
      const payer = s.funder === "venue" ? s.issuerVenueId : null;
      const key = `${s.funder}|${payer ?? ""}`;
      const costMinor = Math.round(s.points * POINT_MINOR * costRatio);
      const own = s.funder === "venue" && payer === receiverVenueId;
      const settlementMinor = own ? 0 : s.funder === "venue" ? Math.round(s.points * POINT_MINOR * this.config.settlementRatio) : costMinor;
      const line = lines.get(key) ?? { funder: s.funder, payerVenueId: payer, receiverVenueId, points: 0, settlementMinor: 0, costMinor: 0 };
      line.points += s.points;
      line.costMinor += costMinor;
      line.settlementMinor += settlementMinor;
      lines.set(key, line);
    }
    return [...lines.values()];
  }

  async useVoucher(raw: { voucherId: string; venueId: string }): Promise<VoucherResult> {
    return this.withVoucher(raw, (v, now) => {
      if (v.status === "used") return { ok: true, replayed: true, voucher: { ...v } };
      if (v.status !== "active") return { ok: false, code: v.status === "expired" ? "VOUCHER_EXPIRED" : "VOUCHER_NOT_ACTIVE" };
      if (v.venueId !== raw.venueId) return { ok: false, code: "VOUCHER_WRONG_VENUE" };
      if (now > Date.parse(v.expiresAt)) {
        v.status = "expired";
        return { ok: false, code: "VOUCHER_EXPIRED" };
      }
      if (now < Date.parse(v.usableFrom)) return { ok: false, code: "VOUCHER_NOT_ACTIVE" };
      v.status = "used";
      return { ok: true, replayed: false, voucher: { ...v } };
    });
  }

  /** Anula un cupón aún sin usar y devuelve los puntos a los mismos emisores y fondeadores, con al menos 7 días de vigencia. */
  async cancelVoucher(raw: { voucherId: string; venueId: string }): Promise<VoucherResult> {
    return this.withVoucher(raw, (v, now) => {
      const red = this.redemptions.get(v.id)!;
      if (v.status === "canceled") return { ok: true, replayed: true, voucher: { ...v }, restoredPoints: red.points };
      if (v.status !== "active") return { ok: false, code: "VOUCHER_NOT_ACTIVE" };
      if (v.venueId !== raw.venueId) return { ok: false, code: "VOUCHER_WRONG_VENUE" };
      for (const s of red.slices) {
        const origin = this.lots.get(s.lotId)!;
        this.addLot({ orderId: null, customerId: v.customerId, issuerVenueId: s.issuerVenueId, funder: s.funder, kind: "restore", points: s.points, expiresAt: Math.max(origin.expiresAt, now + RESTORE_MIN_DAYS * DAY) }, v.venueId, now, `cancel:${v.id}`);
      }
      red.voided = true;
      v.status = "canceled";
      return { ok: true, replayed: false, voucher: { ...v }, restoredPoints: red.points };
    });
  }

  private async withVoucher(raw: { voucherId: string; venueId: string }, fn: (v: Voucher, now: number) => VoucherResult): Promise<VoucherResult> {
    const parsed = voucherCommandSchema.safeParse(raw);
    if (!parsed.success) return { ok: false, code: "INVALID_INPUT" };
    const voucher = this.vouchers.get(parsed.data.voucherId);
    if (!voucher) return { ok: false, code: "VOUCHER_NOT_FOUND" };
    return this.lock.run(voucher.customerId, async () => {
      const v = this.vouchers.get(voucher.id)!;
      const now = this.now().getTime();
      if (v.status === "active" && now > Date.parse(v.expiresAt)) v.status = "expired";
      await this.persist();
      return fn(v, now);
    });
  }

  // --- Lecturas -----------------------------------------------------------------------------------------------------------------------

  /** Saldo utilizable en un bar (o el total de la cuenta si no se indica). En modo por local, solo lo emitido en ese bar. */
  balance(customerId: string, venueId?: string, at: Date = this.now()): number {
    const now = at.getTime();
    let sum = 0;
    for (const l of this.lots.values()) {
      if (l.customerId !== customerId || l.remaining <= 0 || l.expiresAt <= now) continue;
      if (venueId && this.config.mode === "venue" && l.issuerVenueId !== venueId) continue;
      sum += l.remaining;
    }
    return sum;
  }

  /** Puntos vigentes de todos los clientes (pasivo del programa, en puntos). */
  balanceTotal(at: Date = this.now()): number {
    const now = at.getTime();
    let sum = 0;
    for (const l of this.lots.values()) if (l.remaining > 0 && l.expiresAt > now) sum += l.remaining;
    return sum;
  }

  /** Saldo por bar emisor. Útil para mostrar «cuánto ganaste dónde» aunque el canje sea compartido. */
  balanceByIssuer(customerId: string, at: Date = this.now()): Record<string, number> {
    const now = at.getTime();
    const out: Record<string, number> = {};
    for (const l of this.lots.values()) {
      if (l.customerId !== customerId || l.remaining <= 0 || l.expiresAt <= now) continue;
      out[l.issuerVenueId] = (out[l.issuerVenueId] ?? 0) + l.remaining;
    }
    return out;
  }

  /** Próximo vencimiento de puntos con saldo. */
  nextExpiry(customerId: string, at: Date = this.now()): { at: string; points: number } | null {
    const now = at.getTime();
    const live = [...this.lots.values()].filter((l) => l.customerId === customerId && l.remaining > 0 && l.expiresAt > now).sort((a, b) => a.expiresAt - b.expiresAt);
    if (live.length === 0) return null;
    const first = live[0].expiresAt;
    return { at: new Date(first).toISOString(), points: live.filter((l) => l.expiresAt === first).reduce((a, l) => a + l.remaining, 0) };
  }

  vouchersOf(customerId: string): Voucher[] {
    return [...this.vouchers.values()].filter((v) => v.customerId === customerId).map((v) => ({ ...v }));
  }

  order(orderId: string): Readonly<OrderRec> | undefined {
    return this.orders.get(orderId);
  }

  history(customerId: string): readonly Entry[] {
    return this.entries.filter((e) => e.customerId === customerId);
  }

  allEntries(): readonly Entry[] {
    return this.entries;
  }

  /** Invariante de conservación: por cliente, la suma de asientos iguala el saldo de sus lotes y ningún lote queda negativo. */
  conservationProblems(): string[] {
    const problems: string[] = [];
    const sums = new Map<string, number>();
    for (const e of this.entries) sums.set(e.customerId, (sums.get(e.customerId) ?? 0) + e.points);
    const lotSums = new Map<string, number>();
    for (const l of this.lots.values()) {
      if (l.remaining < 0) problems.push(`${l.id}: saldo negativo`);
      if (l.reversed > l.points) problems.push(`${l.id}: revirtió más de lo emitido`);
      lotSums.set(l.customerId, (lotSums.get(l.customerId) ?? 0) + l.remaining);
    }
    for (const [customer, total] of sums) if (total !== (lotSums.get(customer) ?? 0)) problems.push(`${customer}: asientos ${total} ≠ lotes ${lotSums.get(customer) ?? 0}`);
    for (const r of this.redemptions.values()) {
      const spent = r.slices.reduce((a, s) => a + s.points, 0);
      if (spent !== r.points) problems.push(`${r.id}: cupón de ${r.points} puntos con solo ${spent} consumidos`);
    }
    return problems;
  }

  /** Vence todos los puntos y cupones cuya fecha pasó. Backend lo hará con un barrido programado (PEN-005 y pendiente 3 de fidelizacion.md). */
  sweep(at: Date = this.now()): void {
    const now = at.getTime();
    for (const customerId of new Set([...this.lots.values()].map((l) => l.customerId))) this.expireCustomer(customerId, now);
    for (const v of this.vouchers.values()) if (v.status === "active" && now > Date.parse(v.expiresAt)) v.status = "expired";
  }

  report(): LedgerReport {
    const lotValues = [...this.lots.values()];
    const sum = (f: (l: Lot) => number, p: (l: Lot) => boolean = () => true) => lotValues.filter(p).reduce((a, l) => a + f(l), 0);
    const entrySum = (kind: Entry["kind"]) => this.entries.filter((e) => e.kind === kind).reduce((a, e) => a + e.points, 0);
    const redemptions = [...this.redemptions.values()];
    const voucherCounts = { active: 0, used: 0, expired: 0, canceled: 0 };
    for (const v of this.vouchers.values()) voucherCounts[v.status] += 1;
    const live = redemptions.filter((r) => !r.voided);
    const used = live.filter((r) => this.vouchers.get(r.voucherId)?.status === "used");
    return {
      mode: this.config.mode,
      orders: this.orders.size,
      issuedPoints: sum((l) => l.points, (l) => l.kind !== "restore"),
      basePoints: sum((l) => l.points, (l) => l.kind === "base"),
      bonusPoints: sum((l) => l.points, (l) => l.kind === "bonus"),
      reversedPoints: -entrySum("reversal"),
      unrecoveredPoints: [...this.orders.values()].reduce((a, o) => a + o.unrecoveredPoints, 0),
      redeemedPoints: live.reduce((a, r) => a + r.points, 0),
      restoredPoints: sum((l) => l.points, (l) => l.kind === "restore"),
      expiredPoints: -entrySum("expire"),
      outstandingPoints: sum((l) => l.remaining),
      redemptions: live.length,
      vouchers: voucherCounts,
      customersRedeemed: new Set(live.map((r) => r.customerId)).size,
      committed: this.costBlock(live),
      incurred: this.costBlock(used),
    };
  }

  private costBlock(list: readonly Redemption[]): CostBlock {
    const block = emptyBlock();
    const pair = new Map<string, number>();
    const venue = (id: string) => (block.perVenue[id] ??= { netCostMinor: 0, borneMinor: 0, settlementPaidMinor: 0, settlementReceivedMinor: 0 });
    for (const r of list) {
      for (const f of r.funding) {
        block.costMinor += f.costMinor;
        block.costByFunder[f.funder] += f.costMinor;
        const receiver = venue(f.receiverVenueId);
        receiver.borneMinor += f.costMinor;
        if (f.funder === "venue" && f.payerVenueId === f.receiverVenueId) {
          receiver.netCostMinor += f.costMinor;
        } else {
          receiver.netCostMinor += f.costMinor - f.settlementMinor;
          receiver.settlementReceivedMinor += f.settlementMinor;
          if (f.funder === "venue" && f.payerVenueId) {
            const payer = venue(f.payerVenueId);
            payer.netCostMinor += f.settlementMinor;
            payer.settlementPaidMinor += f.settlementMinor;
            const k = `${f.payerVenueId}>${f.receiverVenueId}`;
            pair.set(k, (pair.get(k) ?? 0) + f.settlementMinor);
          }
        }
      }
    }
    block.settlement = [...pair].map(([k, minor]) => {
      const [fromVenueId, toVenueId] = k.split(">");
      return { fromVenueId, toVenueId, minor };
    });
    return block;
  }

  // --- Internos -----------------------------------------------------------------------------------------------------------------------

  private nextSeq(): number {
    this.seq += 1;
    return this.seq;
  }

  private addLot(init: Pick<Lot, "orderId" | "customerId" | "issuerVenueId" | "funder" | "kind" | "points" | "expiresAt">, venueId: string, at: number, ref: string): string {
    const seq = this.nextSeq();
    const lot: Lot = { id: `lot-${seq}`, seq, remaining: init.points, reverseTarget: 0, reversed: 0, ...init };
    this.lots.set(lot.id, lot);
    this.entry(lot.kind === "restore" ? "restore" : "earn", lot, init.points, at, ref, venueId);
    return lot.id;
  }

  private entry(kind: Entry["kind"], lot: Lot, points: number, at: number, ref: string, venueId?: string): void {
    this.entries.push({ seq: this.nextSeq(), kind, customerId: lot.customerId, venueId: venueId ?? lot.issuerVenueId, lotId: lot.id, orderId: lot.orderId, points, at, ref });
  }

  /** Lotes con saldo que sirven en este bar, los que vencen antes primero (FIFO por vencimiento). */
  private usableLots(customerId: string, venueId: string, now: number): Lot[] {
    return [...this.lots.values()]
      .filter((l) => l.customerId === customerId && l.remaining > 0 && l.expiresAt > now && (this.config.mode === "shared" || l.issuerVenueId === venueId))
      .sort((a, b) => a.expiresAt - b.expiresAt || a.seq - b.seq);
  }

  private expireCustomer(customerId: string, now: number): void {
    for (const l of this.lots.values()) {
      if (l.customerId !== customerId || l.remaining <= 0 || l.expiresAt > now) continue;
      this.entry("expire", l, -l.remaining, now, "expiry");
      l.remaining = 0;
    }
  }
}

export function createRewardsLedger(config: PilotConfig, deps?: LedgerDeps): RewardsLedger {
  return new RewardsLedger(config, deps);
}
