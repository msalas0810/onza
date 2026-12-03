import { describe, expect, it } from "vitest";
import { closeState, itemNames, openOrders, slowDrinks, type FinanceReport } from "../../src/features/analytics/close-out";

const report = (extra: Partial<FinanceReport> = {}): FinanceReport => ({
  orders: 4,
  delivered_orders: 3,
  canceled_orders: 1,
  captured_minor: 900,
  refunded_minor: 0,
  net_minor: 900,
  redeemed_minor: 0,
  issues: [],
  ...extra,
});
const issue = { kind: "cobrado_sin_entrega" as const, order_code: "A", total_minor: 1, captured_minor: 1, day: "2026-12-02" };

describe("estado del cierre", () => {
  it("cuadra solo si no hay discrepancias ni pedidos abiertos", () => {
    expect(closeState(report())).toBe("balanced");
    expect(openOrders(report({ orders: 6 }))).toBe(2);
    expect(closeState(report({ orders: 6 }))).toBe("open");
    expect(closeState(report({ orders: 6, issues: [issue] }))).toBe("issues");
    expect(closeState(report({ orders: 0, delivered_orders: 0, canceled_orders: 0 }))).toBe("empty");
  });
});

const timed = (minutes: number, items: string) => ({
  preparing_at: "2026-12-02T22:00:00Z",
  ready_at: new Date(Date.parse("2026-12-02T22:00:00Z") + minutes * 60_000).toISOString(),
  items,
});

describe("qué tragos tardan más", () => {
  it("separa los productos del texto de la exportación, aunque un nombre traiga punto y coma", () => {
    expect(itemNames("2× Mojito; 1× Ron; doble; 3× Cerveza 330 ml")).toEqual(["Mojito", "Ron; doble", "Cerveza 330 ml"]);
    expect(itemNames(null)).toEqual([]);
  });

  it("usa la mediana por pedido y exige tres pedidos antes de nombrar un producto", () => {
    const result = slowDrinks([
      timed(4, "1× Cerveza"),
      timed(2, "1× Cerveza"),
      timed(3, "3× Cerveza"),
      timed(10, "1× Mojito; 1× Cerveza"),
      timed(8, "1× Mojito"),
      timed(30, "1× Mojito"),
      timed(20, "1× Raro"),
      { preparing_at: null, ready_at: null, items: "1× Mojito" },
      { preparing_at: "2026-12-02T22:00:00Z", ready_at: "2026-12-02T21:00:00Z", items: "1× Mojito" },
    ]);
    expect(result.timedOrders).toBe(7);
    expect(result.medianSeconds).toBe(8 * 60);
    expect(result.drinks).toEqual([
      { name: "Mojito", orders: 3, medianSeconds: 10 * 60 },
      { name: "Cerveza", orders: 4, medianSeconds: 3.5 * 60 },
    ]);
  });

  it("sin datos no inventa nada", () => {
    expect(slowDrinks([])).toEqual({ timedOrders: 0, medianSeconds: null, drinks: [] });
  });
});
