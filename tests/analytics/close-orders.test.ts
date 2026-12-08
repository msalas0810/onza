import { describe, expect, it } from "vitest";
import { closeOrders, isPending, pendingMinor, type CloseOrder } from "../../src/features/analytics/close-out";

const order = (code: string, extra: Partial<CloseOrder> = {}): CloseOrder => ({
  code,
  status: "delivered",
  night: "2026-12-05",
  created_at: "2026-12-06T05:40:00Z",
  delivered_at: "2026-12-06T05:55:00Z",
  total_minor: 500_000,
  captured_minor: 500_000,
  refunded_minor: 0,
  items: "1× Mojito",
  ...extra,
});

describe("pedidos que explican el cierre", () => {
  const orders = [
    order("A1"),
    order("A2", { refunded_minor: 500_000 }), // devuelto después: sigue en su noche
    order("A3", { status: "preparing", captured_minor: 0 }),
    order("A4", { status: "delivered", captured_minor: 0 }), // entregado sin cobro
    order("A5", { status: "canceled", captured_minor: 0 }),
    order("A6", { status: "expired", captured_minor: 0 }),
  ];
  it("cobrados y devueltos salen de los montos de cada pedido", () => {
    expect(closeOrders("captured", orders, new Set()).map((o) => o.code)).toEqual(["A1", "A2"]);
    expect(closeOrders("refunded", orders, new Set()).map((o) => o.code)).toEqual(["A2"]);
  });
  it("pendiente: vivo o entregado sin cobro; lo cancelado o vencido no se cobra", () => {
    expect(closeOrders("pending", orders, new Set()).map((o) => o.code)).toEqual(["A3", "A4"]);
    expect(isPending(order("X", { status: "uncollected", captured_minor: 0 }))).toBe(false);
    expect(pendingMinor(orders)).toBe(1_000_000);
  });
  it("por revisar usa los códigos que marcó la base", () => {
    expect(closeOrders("issues", orders, new Set(["A4"])).map((o) => o.code)).toEqual(["A4"]);
  });
});
