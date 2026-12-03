import { describe, expect, it } from "vitest";
import { fallbackDelay } from "../../src/features/orders/fallback-delay";

describe("consulta de respaldo sin canal en vivo", () => {
  it("insiste rápido al principio y nunca deja de consultar", () => {
    expect([0, 1, 2, 3].map(fallbackDelay)).toEqual([15_000, 15_000, 15_000, 15_000]);
    expect([4, 5, 500].map(fallbackDelay)).toEqual([30_000, 30_000, 30_000]);
  });
});
