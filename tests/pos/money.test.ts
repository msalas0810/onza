import { describe, expect, it } from "vitest";
import { cashSuggestions, changeFor, countDrawer, parseColones, splitEven, splitEvenColones, tipFor } from "@/features/pos/money";
import { posCode } from "@/features/pos/messages";

describe("montos de caja", () => {
  it("lee colones escritos a mano", () => {
    expect(parseColones("4500")).toBe(450000);
    expect(parseColones("₡4.500")).toBe(450000);
    expect(parseColones("4500,50")).toBe(450050);
    expect(parseColones("-3")).toBeNull();
    expect(parseColones("abc")).toBeNull();
  });
  it("divide en partes que suman exactamente el total", () => {
    for (const [t, n] of [[979646, 3], [100, 7], [0, 2], [5, 5]] as const) {
      const parts = splitEven(t, n);
      expect(parts).toHaveLength(n);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(t);
      expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1);
    }
    const c = splitEvenColones(979646, 3);
    expect(c.reduce((a, b) => a + b, 0)).toBe(979646);
    expect(c.slice(1).every((v) => v % 100 === 0)).toBe(true);
    expect(() => splitEven(10, 0)).toThrow();
  });
  it("calcula el vuelto y sugiere billetes", () => {
    expect(changeFor(1000000, 979646)).toBe(20354);
    expect(changeFor(900000, 979646)).toBeNull();
    expect(changeFor(1000000, 900000, 100000)).toBe(0);
    expect(cashSuggestions(979646)).toEqual([979646, 1000000, 2000000]);
    expect(tipFor(979646, 10)).toBe(98000);
  });
  it("cuenta la gaveta por denominación", () => {
    expect(countDrawer({ 20000: 2, 1000: 3, 5: 1 })).toBe(4300500);
  });
  it("reconoce el código exacto del error", () => {
    expect(posCode("PRODUCT_NOT_FOUND")).toBe("PRODUCT_NOT_FOUND");
    expect(posCode("ERROR: NOT_FOUND (P0001)")).toBe("NOT_FOUND");
    expect(posCode("APPROVAL_INVALID")).toBe("APPROVAL_INVALID");
    expect(posCode("algo raro")).toBe("UNKNOWN_ERROR");
  });
});
