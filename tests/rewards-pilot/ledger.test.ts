import { describe, expect, it } from "vitest";
import { PILOT_REWARDS, catalogProblems } from "@/features/rewards-pilot/catalog";
import { NoLock } from "@/features/rewards-pilot/ledger";
import { DAY, HOUR, T0, captured, make, refunded } from "./helpers";

/** Todo es ficticio: clientes c1…c4 y los bares del catálogo del piloto. Nada toca la base de datos ni un proveedor de pago. */

describe("acumulación", () => {
  it("5 % del efectivo pagado: ₡10.000 dan 500 puntos, y volver dentro de 14 días suma 50 % más", async () => {
    const { ledger } = make("shared");
    const first = await ledger.applyEvent(captured({ at: T0 }));
    expect(first).toMatchObject({ ok: true, basePoints: 500, bonusPoints: 0 });
    const back = await ledger.applyEvent(captured({ at: T0 + 5 * DAY, venueId: "v-sur" }));
    expect(back).toMatchObject({ ok: true, basePoints: 500, bonusPoints: 250 });
    expect(ledger.balance("c1", undefined, new Date(T0 + 5 * DAY))).toBe(1_250);
  });

  it("no hay bono por partir la cuenta el mismo día ni por volver pasada la ventana", async () => {
    const { ledger } = make("shared");
    await ledger.applyEvent(captured({ at: T0 }));
    expect(await ledger.applyEvent(captured({ at: T0 + 2 * HOUR }))).toMatchObject({ bonusPoints: 0 });
    expect(await ledger.applyEvent(captured({ at: T0 + 20 * DAY }))).toMatchObject({ bonusPoints: 0 });
  });

  it("por local, la compra previa en otro bar no cuenta como volver; compartido sí", async () => {
    for (const [mode, bonus] of [["venue", 0], ["shared", 250]] as const) {
      const { ledger } = make(mode);
      await ledger.applyEvent(captured({ at: T0, venueId: "v-norte" }));
      const r = await ledger.applyEvent(captured({ at: T0 + 3 * DAY, venueId: "v-centro" }));
      expect(r).toMatchObject({ ok: true, bonusPoints: bonus });
    }
  });

  it("una compra reembolsada por completo no sirve de base para el bono", async () => {
    const { ledger } = make("shared");
    const a = captured({ at: T0 });
    await ledger.applyEvent(a);
    await ledger.applyEvent(refunded(a.orderId, a.paidMinor));
    expect(await ledger.applyEvent(captured({ at: T0 + 3 * DAY }))).toMatchObject({ bonusPoints: 0 });
  });

  it("rechaza entradas inválidas sin tocar el libro", async () => {
    const { ledger } = make("shared");
    expect(await ledger.applyEvent({ ...captured(), paidMinor: 0 })).toEqual({ ok: false, code: "INVALID_INPUT" });
    expect(await ledger.applyEvent({ ...captured(), occurredAt: "ayer" })).toEqual({ ok: false, code: "INVALID_INPUT" });
    expect(ledger.allEntries()).toHaveLength(0);
  });
});

describe("eventos duplicados", () => {
  it("el mismo evento dos veces abona una sola vez y devuelve el resultado original", async () => {
    const { ledger } = make("shared");
    const e = captured();
    const first = await ledger.applyEvent(e);
    const again = await ledger.applyEvent(e);
    expect(first).toMatchObject({ ok: true, replayed: false, basePoints: 500 });
    expect(again).toMatchObject({ ok: true, replayed: true, basePoints: 500 });
    expect(ledger.balance("c1", undefined, new Date(T0))).toBe(500);
    expect(ledger.allEntries()).toHaveLength(1);
  });

  it("el mismo pedido con otro eventId (reintento del proveedor) no abona dos veces", async () => {
    const { ledger } = make("shared");
    const e = captured();
    await ledger.applyEvent(e);
    const dup = await ledger.applyEvent({ ...e, eventId: "otro-evento" });
    expect(dup).toMatchObject({ ok: true, replayed: true, duplicateOrder: true, basePoints: 500 });
    expect(ledger.balance("c1", undefined, new Date(T0))).toBe(500);
  });

  it("diez copias simultáneas del mismo evento producen un solo lote", async () => {
    const { ledger } = make("shared");
    const e = captured();
    const results = await Promise.all(Array.from({ length: 10 }, () => ledger.applyEvent(e)));
    expect(results.filter((r) => r.ok && !r.replayed)).toHaveLength(1);
    expect(ledger.balance("c1", undefined, new Date(T0))).toBe(500);
    expect(ledger.conservationProblems()).toEqual([]);
  });

  it("el reembolso repetido revierte una sola vez", async () => {
    const { ledger } = make("shared");
    const e = captured();
    await ledger.applyEvent(e);
    const r = refunded(e.orderId, 400_000);
    const a = await ledger.applyEvent(r);
    const b = await ledger.applyEvent(r);
    expect(a).toMatchObject({ ok: true, replayed: false, reversedPoints: 200 });
    expect(b).toMatchObject({ ok: true, replayed: true, reversedPoints: 200 });
    expect(ledger.balance("c1", undefined, new Date(T0))).toBe(300);
  });
});

describe("devolución parcial", () => {
  it("revierte la fracción proporcional, redondeando a favor del local, y sumar parciales no pasa del total", async () => {
    const { ledger } = make("shared");
    const e = captured({ paidMinor: 1_000_000 }); // 500 puntos
    await ledger.applyEvent(e);
    // 33,3 % de 500 = 166,5 → 167
    expect(await ledger.applyEvent(refunded(e.orderId, 333_333))).toMatchObject({ reversedPoints: 167, unrecoveredPoints: 0 });
    // el segundo parcial lleva lo devuelto a 66,6666 % → 333,33 → 334 acumulado: +167
    expect(await ledger.applyEvent(refunded(e.orderId, 333_334))).toMatchObject({ reversedPoints: 167 });
    // el resto cierra en 500 exactos: nunca se revierte de más
    expect(await ledger.applyEvent(refunded(e.orderId, 333_333))).toMatchObject({ reversedPoints: 166 });
    expect(ledger.balance("c1", undefined, new Date(T0))).toBe(0);
    expect(ledger.report().reversedPoints).toBe(500);
    expect(ledger.conservationProblems()).toEqual([]);
  });

  it("el bono de regreso se revierte en proporción junto con los puntos base", async () => {
    const { ledger } = make("shared");
    await ledger.applyEvent(captured({ at: T0 }));
    const back = captured({ at: T0 + 2 * DAY }); // 500 base + 250 bono
    await ledger.applyEvent(back);
    const r = await ledger.applyEvent(refunded(back.orderId, 500_000, { at: T0 + 3 * DAY }));
    expect(r).toMatchObject({ ok: true, reversedPoints: 375 }); // 250 + 125
    expect(ledger.balance("c1", undefined, new Date(T0 + 3 * DAY))).toBe(500 + 375);
  });

  it("si los puntos ya se gastaron, lo no recuperable queda a la vista y el saldo no baja de cero", async () => {
    const { ledger, clock } = make("venue");
    const orders = [captured(), captured({ at: T0 + 1 * DAY })];
    for (const o of orders) await ledger.applyEvent(o);
    // 500 + 500 + 250 de bono = 1.250; la limonada cuesta 1.500: acumulo otra compra
    const third = captured({ at: T0 + 2 * DAY });
    await ledger.applyEvent(third); // +500 +250 → 2.000
    clock.advance(2 * DAY);
    const got = await ledger.redeem({ idempotencyKey: "canje-0001", customerId: "c1", venueId: "v-norte", rewardId: "r-limonada" });
    expect(got.ok).toBe(true);
    const left = ledger.balance("c1", "v-norte");
    expect(left).toBe(500);
    // reembolso total de la tercera compra: solo quedan 500 sin gastar de todo el saldo
    const r = await ledger.applyEvent(refunded(third.orderId, third.paidMinor, { at: T0 + 2 * DAY }));
    if (!r.ok) throw new Error(r.code);
    expect(r.reversedPoints + r.unrecoveredPoints).toBe(750);
    expect(ledger.balance("c1", "v-norte")).toBeGreaterThanOrEqual(0);
    expect(ledger.report().unrecoveredPoints).toBe(r.unrecoveredPoints);
    expect(ledger.conservationProblems()).toEqual([]);
  });

  it("rechaza reembolsar más de lo pagado y un reembolso sin compra previa", async () => {
    const { ledger } = make("shared");
    const e = captured();
    await ledger.applyEvent(e);
    await ledger.applyEvent(refunded(e.orderId, 900_000));
    expect(await ledger.applyEvent(refunded(e.orderId, 200_000))).toEqual({ ok: false, code: "REFUND_EXCEEDS_PAID" });
    expect(await ledger.applyEvent(refunded("no-existe", 100))).toEqual({ ok: false, code: "ORDER_NOT_FOUND" });
  });
});

async function withBalance(mode: "venue" | "shared", points: number, deps = {}) {
  const w = make(mode, { pointsValidDays: 3_650 }, deps);
  // Pedidos de ₡10.000 al 5 % separados por 15 días (sin bono) hasta juntar los puntos pedidos.
  let at = T0;
  let total = 0;
  while (total < points) {
    const r = await w.ledger.applyEvent(captured({ at, customerId: "c1" }));
    total += r.ok && "basePoints" in r ? r.basePoints + r.bonusPoints : 0;
    at += 15 * DAY;
  }
  w.clock.state.t = at;
  return w;
}

describe("dos intentos simultáneos de canje", () => {
  it("con saldo para uno solo, uno canjea y el otro recibe INSUFFICIENT_POINTS", async () => {
    // 1.500 puntos = 3 pedidos de 500; la limonada cuesta 1.500.
    const { ledger } = await withBalance("shared", 1_500);
    expect(ledger.balance("c1")).toBe(1_500);
    const [a, b] = await Promise.all([
      ledger.redeem({ idempotencyKey: "intento-aaaa", customerId: "c1", venueId: "v-norte", rewardId: "r-limonada" }),
      ledger.redeem({ idempotencyKey: "intento-bbbb", customerId: "c1", venueId: "v-sur", rewardId: "r-limonada" }),
    ]);
    const oks = [a, b].filter((r) => r.ok);
    const fails = [a, b].filter((r) => !r.ok);
    expect(oks).toHaveLength(1);
    expect(fails).toEqual([{ ok: false, code: "INSUFFICIENT_POINTS" }]);
    expect(ledger.balance("c1")).toBe(0);
    expect(ledger.report().redemptions).toBe(1);
    expect(ledger.conservationProblems()).toEqual([]);
  });

  it("CONTROL NEGATIVO: sin bloqueo el mismo escenario gasta dos veces (la prueba detecta la carrera)", async () => {
    const { ledger } = await withBalance("shared", 1_500, { lock: new NoLock() });
    const [a, b] = await Promise.all([
      ledger.redeem({ idempotencyKey: "intento-aaaa", customerId: "c1", venueId: "v-norte", rewardId: "r-limonada" }),
      ledger.redeem({ idempotencyKey: "intento-bbbb", customerId: "c1", venueId: "v-sur", rewardId: "r-limonada" }),
    ]);
    expect([a.ok, b.ok]).toEqual([true, true]);
    expect(ledger.conservationProblems().length).toBeGreaterThan(0);
  });

  it("la misma clave de idempotencia en paralelo da un solo cupón; la segunda es una repetición", async () => {
    const { ledger } = await withBalance("shared", 3_000);
    const cmd = { idempotencyKey: "reintento-timeout", customerId: "c1", venueId: "v-norte", rewardId: "r-limonada" };
    const rs = await Promise.all([ledger.redeem(cmd), ledger.redeem(cmd), ledger.redeem(cmd)]);
    expect(rs.every((r) => r.ok)).toBe(true);
    const ids = new Set(rs.map((r) => (r.ok ? r.voucher.id : "")));
    expect(ids.size).toBe(1);
    expect(rs.filter((r) => r.ok && !r.replayed)).toHaveLength(1);
    expect(ledger.balance("c1")).toBe(1_500);
  });

  it("la misma clave con otra recompensa es un conflicto, no un segundo canje", async () => {
    const { ledger } = await withBalance("shared", 3_000);
    await ledger.redeem({ idempotencyKey: "clave-usada-1", customerId: "c1", venueId: "v-norte", rewardId: "r-limonada" });
    const r = await ledger.redeem({ idempotencyKey: "clave-usada-1", customerId: "c1", venueId: "v-norte", rewardId: "r-papas" });
    expect(r).toEqual({ ok: false, code: "IDEMPOTENCY_CONFLICT" });
    expect(ledger.balance("c1")).toBe(1_500);
  });

  it("veinte intentos simultáneos canjean exactamente floor(saldo / costo)", async () => {
    const { ledger } = await withBalance("shared", 6_000);
    const balance = ledger.balance("c1");
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => ledger.redeem({ idempotencyKey: `masivo-${String(i).padStart(4, "0")}`, customerId: "c1", venueId: i % 2 ? "v-norte" : "v-centro", rewardId: "r-limonada" })),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(Math.floor(balance / 1_500));
    expect(ledger.balance("c1")).toBe(balance % 1_500);
    expect(ledger.conservationProblems()).toEqual([]);
  });

  it("dos clientes distintos no se bloquean ni se mezclan", async () => {
    const w = make("shared");
    for (const c of ["c1", "c2"]) {
      let at = T0;
      for (let i = 0; i < 3; i += 1) {
        await w.ledger.applyEvent(captured({ customerId: c, at }));
        at += 15 * DAY;
      }
    }
    w.clock.state.t = T0 + 46 * DAY;
    const rs = await Promise.all(["c1", "c2"].map((customerId) => w.ledger.redeem({ idempotencyKey: `clave-${customerId}-1`, customerId, venueId: "v-norte", rewardId: "r-limonada" })));
    expect(rs.every((r) => r.ok)).toBe(true);
  });
});

describe("por local frente a compartido", () => {
  it("por local, 3 pedidos en tres bares no alcanzan para nada; compartido sí", async () => {
    for (const [mode, expectOk] of [["venue", false], ["shared", true]] as const) {
      const { ledger, clock } = make(mode);
      let at = T0;
      for (const venueId of ["v-norte", "v-centro", "v-sur"]) {
        await ledger.applyEvent(captured({ venueId, at }));
        at += 15 * DAY;
      }
      clock.state.t = at;
      const r = await ledger.redeem({ idempotencyKey: "comparar-001", customerId: "c1", venueId: "v-norte", rewardId: "r-limonada" });
      expect(r.ok).toBe(expectOk);
    }
  });

  it("modo por local: el emisor y el que entrega son el mismo, sin traspaso entre bares", async () => {
    const { ledger, clock } = await withBalance("venue", 1_500);
    clock.advance(0);
    const r = await ledger.redeem({ idempotencyKey: "propio-0001", customerId: "c1", venueId: "v-norte", rewardId: "r-limonada" });
    expect(r.ok && r.funding).toEqual([{ funder: "venue", payerVenueId: "v-norte", receiverVenueId: "v-norte", points: 1_500, settlementMinor: 0, costMinor: 30_000 }]);
    expect(ledger.report().committed.settlement).toEqual([]);
  });

  it("modo compartido: el bar emisor le paga al que entrega 35 % del valor y el neto suma el costo real", async () => {
    const { ledger, clock } = make("shared");
    let at = T0;
    for (const venueId of ["v-norte", "v-norte", "v-norte"]) {
      await ledger.applyEvent(captured({ venueId, at }));
      at += 15 * DAY;
    }
    clock.state.t = at;
    const r = await ledger.redeem({ idempotencyKey: "cruzado-001", customerId: "c1", venueId: "v-sur", rewardId: "r-limonada" });
    expect(r.ok && r.funding[0]).toMatchObject({ funder: "venue", payerVenueId: "v-norte", receiverVenueId: "v-sur", points: 1_500, settlementMinor: 52_500, costMinor: 30_000 });
    const { committed } = ledger.report();
    expect(committed.settlement).toEqual([{ fromVenueId: "v-norte", toVenueId: "v-sur", minor: 52_500 }]);
    // Norte paga ₡525; Sur entrega algo que le cuesta ₡300 y recibe ₡525: gana ₡225. Neto de la red = costo real ₡300.
    expect(committed.perVenue["v-norte"].netCostMinor).toBe(52_500);
    expect(committed.perVenue["v-sur"].netCostMinor).toBe(-22_500);
    const net = Object.values(committed.perVenue).reduce((a, v) => a + v.netCostMinor, 0);
    expect(net + committed.costByFunder.sponsor + committed.costByFunder.onza).toBe(committed.costMinor);
  });

  it("un patrocinador que financia el bono paga el costo completo de esa parte", async () => {
    const { ledger, clock } = make("venue", { bonusFunder: "sponsor" });
    await ledger.applyEvent(captured({ at: T0 }));
    await ledger.applyEvent(captured({ at: T0 + 2 * DAY })); // 500 base + 250 bono (patrocinador)
    await ledger.applyEvent(captured({ at: T0 + 4 * DAY })); // 500 + 250
    clock.state.t = T0 + 5 * DAY;
    const r = await ledger.redeem({ idempotencyKey: "patrocinio-1", customerId: "c1", venueId: "v-norte", rewardId: "r-limonada" });
    expect(r.ok).toBe(true);
    const lines = r.ok ? r.funding : [];
    expect(lines.map((l) => l.funder).sort()).toEqual(["sponsor", "venue"]);
    const { committed } = ledger.report();
    expect(committed.costByFunder.sponsor).toBeGreaterThan(0);
    expect(committed.costMinor).toBe(committed.costByFunder.sponsor + committed.costByFunder.venue);
  });
});

describe("cupones y vencimientos", () => {
  async function voucherWorld(rewardId: string) {
    const w = await withBalance("shared", 6_500);
    const r = await w.ledger.redeem({ idempotencyKey: "cupon-00001", customerId: "c1", venueId: "v-centro", rewardId });
    if (!r.ok) throw new Error(r.code);
    return { ...w, voucher: r.voucher };
  }

  it("un cupón de regreso no se usa el mismo día; sí en la visita siguiente, y solo en su bar", async () => {
    const { ledger, clock, voucher } = await voucherWorld("r-postre");
    expect(await ledger.useVoucher({ voucherId: voucher.id, venueId: "v-centro" })).toEqual({ ok: false, code: "VOUCHER_NOT_ACTIVE" });
    clock.advance(DAY);
    expect(await ledger.useVoucher({ voucherId: voucher.id, venueId: "v-sur" })).toEqual({ ok: false, code: "VOUCHER_WRONG_VENUE" });
    const used = await ledger.useVoucher({ voucherId: voucher.id, venueId: "v-centro" });
    expect(used).toMatchObject({ ok: true, replayed: false });
    expect(await ledger.useVoucher({ voucherId: voucher.id, venueId: "v-centro" })).toMatchObject({ ok: true, replayed: true });
  });

  it("un cupón vencido no se usa y no devuelve los puntos", async () => {
    const { ledger, clock, voucher } = await voucherWorld("r-segunda");
    const before = ledger.balance("c1");
    clock.advance(8 * DAY);
    expect(await ledger.useVoucher({ voucherId: voucher.id, venueId: "v-centro" })).toEqual({ ok: false, code: "VOUCHER_EXPIRED" });
    expect(ledger.balance("c1")).toBe(before);
    expect(ledger.report().vouchers.expired).toBe(1);
  });

  it("cancelar un cupón sin usar devuelve los puntos una sola vez y anula su costo", async () => {
    const { ledger, clock, voucher } = await voucherWorld("r-limonada");
    const afterRedeem = ledger.balance("c1");
    const cost = ledger.report().committed.costMinor;
    expect(cost).toBeGreaterThan(0);
    const a = await ledger.cancelVoucher({ voucherId: voucher.id, venueId: "v-centro" });
    const b = await ledger.cancelVoucher({ voucherId: voucher.id, venueId: "v-centro" });
    expect(a).toMatchObject({ ok: true, replayed: false, restoredPoints: 1_500 });
    expect(b).toMatchObject({ ok: true, replayed: true });
    expect(ledger.balance("c1")).toBe(afterRedeem + 1_500);
    expect(ledger.report().committed.costMinor).toBe(0);
    clock.advance(DAY);
    expect(await ledger.useVoucher({ voucherId: voucher.id, venueId: "v-centro" })).toEqual({ ok: false, code: "VOUCHER_NOT_ACTIVE" });
    expect(ledger.conservationProblems()).toEqual([]);
  });

  it("un cupón usado ya no se puede cancelar", async () => {
    const { ledger, voucher } = await voucherWorld("r-limonada");
    await ledger.useVoucher({ voucherId: voucher.id, venueId: "v-centro" });
    expect(await ledger.cancelVoucher({ voucherId: voucher.id, venueId: "v-centro" })).toEqual({ ok: false, code: "VOUCHER_NOT_ACTIVE" });
  });

  it("los puntos vencen: FIFO consume primero lo que vence antes y lo vencido no se canjea", async () => {
    const { ledger, clock } = make("shared", { pointsValidDays: 30 });
    await ledger.applyEvent(captured({ at: T0 })); // 500, vence T0+30d
    await ledger.applyEvent(captured({ at: T0 + 12 * DAY, venueId: "v-sur" })); // 500 + 250 de bono, vence T0+42d
    await ledger.applyEvent(captured({ at: T0 + 24 * DAY })); // 500 + 250 de bono, vence T0+54d
    clock.state.t = T0 + 35 * DAY;
    expect(ledger.balance("c1")).toBe(1_500); // el primer lote ya venció
    expect(ledger.nextExpiry("c1")?.at).toBe(new Date(T0 + 42 * DAY).toISOString());
    const r = await ledger.redeem({ idempotencyKey: "vence-00001", customerId: "c1", venueId: "v-norte", rewardId: "r-limonada" });
    expect(r.ok && r.funding.map((f) => f.payerVenueId)).toEqual(["v-sur", "v-norte"]); // primero lo que vence antes
    expect(ledger.report().expiredPoints).toBe(500);
    expect(ledger.conservationProblems()).toEqual([]);
  });
});

describe("catálogo del piloto", () => {
  it("no tiene alcohol, ids repetidos ni costos fuera de rango", () => {
    expect(catalogProblems(PILOT_REWARDS)).toEqual([]);
    expect(PILOT_REWARDS.every((r) => r.alcohol === false)).toBe(true);
    expect(new Set(PILOT_REWARDS.map((r) => r.category))).toEqual(new Set(["food", "experience", "drink_na"]));
  });

  it("detecta una recompensa con alcohol o con costo imposible", () => {
    const bad = [{ ...PILOT_REWARDS[0], alcohol: true as unknown as false }, { ...PILOT_REWARDS[1], costRatio: 1.2 }];
    expect(catalogProblems(bad)).toHaveLength(2);
  });

  it("una recompensa de un solo bar no existe en los demás", async () => {
    const { ledger } = await withBalance("shared", 9_000);
    const r = await ledger.redeem({ idempotencyKey: "taller-0001", customerId: "c1", venueId: "v-norte", rewardId: "r-taller" });
    expect(r).toEqual({ ok: false, code: "REWARD_UNAVAILABLE" });
    expect((await ledger.redeem({ idempotencyKey: "taller-0002", customerId: "c1", venueId: "v-centro", rewardId: "r-taller" })).ok).toBe(true);
  });
});
