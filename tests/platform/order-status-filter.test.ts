import { describe, expect, it } from "vitest";
import { ORDER_STATUS_FILTERS, orderStatusFilterLabels, parseOrderStatusFilter } from "@/features/admin/attention";

describe("filtro por estado de «Ahora»", () => {
  it("acepta solo los estados que abre una cifra", () => {
    for (const status of ORDER_STATUS_FILTERS) expect(parseOrderStatusFilter(status)).toBe(status);
    expect(parseOrderStatusFilter(undefined)).toBeNull();
    expect(parseOrderStatusFilter("")).toBeNull();
    expect(parseOrderStatusFilter("delivered")).toBeNull();
    expect(parseOrderStatusFilter("queued; drop table orders")).toBeNull();
  });
  it("cada estado tiene su rótulo en español", () => {
    for (const status of ORDER_STATUS_FILTERS) expect(orderStatusFilterLabels[status].length).toBeGreaterThan(3);
  });
});
