import { beforeAll, describe, expect, it } from "vitest";
import { breakEven, costPerOrderMinor, programReturn, withEarnPercent } from "@/features/rewards-pilot/economics";
import { DEFAULT_ASSUMPTIONS, evaluate } from "@/features/rewards-pilot/report";
import { DEFAULT_SCENARIO, compareModes, type Comparison } from "@/features/rewards-pilot/simulation";

let cmp: Comparison;
beforeAll(async () => {
  cmp = await compareModes();
});

describe("simulación con clientes ficticios", () => {
  it("es determinista: la misma semilla da exactamente lo mismo", async () => {
    const again = await compareModes();
    expect(again.venue.report).toEqual(cmp.venue.report);
    expect(again.shared.report).toEqual(cmp.shared.report);
  });

  it("ambos modos reciben los mismos pedidos; solo cambia la regla del programa", () => {
    expect(cmp.venue.report.orders).toBe(cmp.shared.report.orders);
    expect(cmp.venue.customers).toBe(cmp.shared.customers);
    expect(cmp.orders).toBeGreaterThan(1_000);
  });

  it("el libro conserva los puntos en ambos modos", () => {
    expect(cmp.venue.conservationProblems).toEqual([]);
    expect(cmp.shared.conservationProblems).toEqual([]);
    for (const m of [cmp.venue, cmp.shared]) {
      const r = m.report;
      // emitido = canjeado + vencido + revertido + vigente (+ devuelto por cupones anulados, que entra como emisión nueva)
      expect(r.issuedPoints + r.restoredPoints).toBe(r.redeemedPoints + r.expiredPoints + r.reversedPoints + r.outstandingPoints + 0);
    }
  });

  it("entregar cada evento dos veces no cambia ningún resultado (eventos duplicados)", async () => {
    const dup = await compareModes({ ...DEFAULT_SCENARIO, duplicateDelivery: true });
    expect(dup.venue.report).toEqual(cmp.venue.report);
    expect(dup.shared.report).toEqual(cmp.shared.report);
  });

  it("por local no hay traspasos entre bares; compartido sí, y la red en conjunto cierra en cero", () => {
    expect(cmp.venue.report.committed.settlement).toEqual([]);
    const s = cmp.shared.report.committed;
    expect(s.settlement.length).toBeGreaterThan(0);
    const paid = Object.values(s.perVenue).reduce((a, v) => a + v.settlementPaidMinor, 0);
    const received = Object.values(s.perVenue).reduce((a, v) => a + v.settlementReceivedMinor, 0);
    expect(paid).toBe(received);
  });

  it("quién financia: el costo neto de los bares más lo que pagan patrocinador y Onza suma el costo real, en ambos modos", () => {
    for (const m of [cmp.venue, cmp.shared]) {
      const b = m.report.committed;
      const venues = Object.values(b.perVenue).reduce((a, v) => a + v.netCostMinor, 0);
      expect(venues + b.costByFunder.sponsor + b.costByFunder.onza).toBe(b.costMinor);
    }
  });

  it("canjear compartido deja menos fuga que por local, con los mismos clientes", () => {
    expect(cmp.shared.breakage).toBeLessThan(cmp.venue.breakage);
    expect(cmp.shared.redeemers).toBeGreaterThanOrEqual(cmp.venue.redeemers);
  });

  it("el costo usado nunca supera el comprometido", () => {
    for (const m of [cmp.venue, cmp.shared]) expect(m.report.incurred.costMinor).toBeLessThanOrEqual(m.report.committed.costMinor);
  });
});

describe("costo por pedido", () => {
  it("el modelo cerrado reproduce el costo medido en el libro, con devengo", () => {
    for (const m of [cmp.venue, cmp.shared]) {
      expect(Math.abs(costPerOrderMinor(m.costModel) - m.fullCostPerOrderMinor)).toBeLessThan(1);
    }
  });

  it("es una fracción pequeña del ticket y el costo real es muy inferior al valor nominal emitido", () => {
    for (const m of [cmp.venue, cmp.shared]) {
      const face = (m.report.issuedPoints / m.report.orders) * 100;
      expect(m.fullCostPerOrderMinor).toBeLessThan(face);
      expect(m.fullCostPerOrderMinor / cmp.avgTicketMinor).toBeLessThan(0.05);
    }
  });

  it("subir el % de acumulación sube el costo en la misma proporción", () => {
    const m = cmp.venue.costModel;
    expect(costPerOrderMinor(withEarnPercent(m, 5, 10))).toBeCloseTo(costPerOrderMinor(m) * 2, 6);
  });
});

describe("visitas adicionales para que sea rentable", () => {
  it("en el punto de equilibrio el resultado neto es cero", () => {
    for (const e of Object.values(evaluate(cmp))) {
      if (!e.breakEven.viable) throw new Error("debería ser viable");
      const r = programReturn(e.input, e.breakEven.extraVisitsPerMember);
      expect(Math.abs(r.netMinor)).toBeLessThan(1);
      expect(programReturn(e.input, e.breakEven.extraVisitsPerMember + 0.5).netMinor).toBeGreaterThan(0);
      expect(programReturn(e.input, Math.max(e.breakEven.extraVisitsPerMember - 0.5, 0)).netMinor).toBeLessThan(0);
    }
  });

  it("el modo compartido pide más visitas de equilibrio que por local (más costo y más conciliación)", () => {
    const e = evaluate(cmp);
    if (!e.venue.breakEven.viable || !e.shared.breakEven.viable) throw new Error("debería ser viable");
    expect(e.shared.breakEven.extraVisitsPerMember).toBeGreaterThan(e.venue.breakEven.extraVisitsPerMember);
  });

  it("si el costo del programa se come el margen de la visita, no es rentable a ningún volumen", () => {
    const r = breakEven({ ticketMinor: 1_000_000, contributionMargin: 0.05, costPerOrderMinor: 60_000, baselineVisits: 5, members: 100, fixedCostMinor: 0 });
    expect(r).toMatchObject({ viable: false, reason: "NO_MARGIN_AFTER_REWARD" });
  });

  it("con los supuestos por defecto, el equilibrio es un aumento de visitas de un dígito o poco más", () => {
    const e = evaluate(cmp, DEFAULT_ASSUMPTIONS);
    for (const x of [e.venue, e.shared]) {
      if (!x.breakEven.viable) throw new Error("debería ser viable");
      expect(x.breakEven.upliftPct).toBeGreaterThan(0);
      expect(x.breakEven.upliftPct).toBeLessThan(25);
    }
  });
});

describe("ejemplo de canje entre bares", () => {
  it("la aritmética del tablero coincide con lo que registra el libro", async () => {
    const { crossExample } = await import("@/features/rewards-pilot/owner-data");
    const { make, captured, T0, DAY } = await import("./helpers");
    const ex = crossExample();
    const { ledger, clock } = make("shared");
    let at = T0;
    for (let i = 0; i < 3; i += 1) {
      await ledger.applyEvent(captured({ venueId: "v-norte", at }));
      at += 15 * DAY;
    }
    clock.state.t = at;
    const r = await ledger.redeem({ idempotencyKey: "ejemplo-0001", customerId: "c1", venueId: "v-sur", rewardId: "r-limonada" });
    expect(r.ok && r.funding[0]).toMatchObject({ settlementMinor: ex.settlementMinor, costMinor: ex.costMinor });
    expect(ex.receiverNetMinor).toBe(ex.costMinor - ex.settlementMinor);
  });
});

describe("patrocinador del bono", () => {
  it("cambia quién paga, no cuánto cuesta", async () => {
    const { buildOwnerData } = await import("@/features/rewards-pilot/owner-data");
    const d = await buildOwnerData();
    const sp = d.sponsored;
    expect(sp.sponsorCostPerOrderMinor).toBeGreaterThan(0);
    expect(sp.venueCostPerOrderMinor + sp.sponsorCostPerOrderMinor).toBeCloseTo(sp.totalCostPerOrderMinor, 6);
    // El costo total con patrocinador es el del modo compartido sin patrocinador, con la misma base.
    expect(Math.abs(sp.totalCostPerOrderMinor - d.modes.shared.fullCostPerOrderMinor)).toBeLessThan(d.modes.shared.fullCostPerOrderMinor * 0.05);
  });
});
