import { describe, expect, it } from "vitest";
import { createDemoWorld, DEMO_CUSTOMER } from "@/features/rewards-pilot/demo-world";

describe("mundo de demostración del cliente", () => {
  it("el mismo historial da saldos distintos según la regla: por local 1.275 y 750; compartido 2.400 en cualquier bar", async () => {
    const venue = await createDemoWorld("venue");
    const shared = await createDemoWorld("shared");
    expect(venue.ledger.balanceByIssuer(DEMO_CUSTOMER)).toEqual({ "v-norte": 1_275, "v-centro": 750 });
    expect(venue.ledger.balance(DEMO_CUSTOMER, "v-norte")).toBe(1_275);
    expect(shared.ledger.balance(DEMO_CUSTOMER, "v-sur")).toBe(2_400);
    expect(venue.ledger.conservationProblems()).toEqual([]);
    expect(shared.ledger.conservationProblems()).toEqual([]);
  });

  it("repetir la última compra no suma; la devolución parcial resta proporcional", async () => {
    const w = await createDemoWorld("shared");
    const before = w.ledger.balance(DEMO_CUSTOMER);
    expect(await w.duplicateLast()).toMatchObject({ ok: true, replayed: true });
    expect(w.ledger.balance(DEMO_CUSTOMER)).toBe(before);
    const r = await w.refundLast(30);
    expect(r).toMatchObject({ ok: true, reversedPoints: 338 }); // 30 % de 1.125 = 337,5 → 338
    expect(w.ledger.balance(DEMO_CUSTOMER)).toBe(before - 338);
  });

  it("dos canjes simultáneos con saldo para uno: uno entra, otro no; con el mismo intento repetido, un solo cupón", async () => {
    const w = await createDemoWorld("shared");
    const [a, b] = await w.redeemTwice("v-norte", "r-papas"); // 2.400 puntos, papas = 1.800
    expect([a.ok, b.ok].sort()).toEqual([false, true]);
    expect([a, b].find((r) => !r.ok)).toEqual({ ok: false, code: "INSUFFICIENT_POINTS" });
    const w2 = await createDemoWorld("shared");
    const [c, d] = await w2.redeemRetry("v-norte", "r-papas");
    expect(c.ok && d.ok && c.voucher.id === d.voucher.id && d.replayed).toBe(true);
    expect(w2.ledger.balance(DEMO_CUSTOMER)).toBe(600);
  });
});
