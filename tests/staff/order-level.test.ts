import { describe, expect, it } from "vitest";
import { orderAgeBand, orderAgeLevel } from "@/features/staff/order-level";

describe("orderAgeLevel", () => {
  it("vale 0 sin edad o sin objetivo válido", () => {
    expect(orderAgeLevel(0, 8)).toBe(0);
    expect(orderAgeLevel(-3, 8)).toBe(0);
    expect(orderAgeLevel(5, 0)).toBe(0);
    expect(orderAgeLevel(Number.NaN, 8)).toBe(0);
  });
  it("llega al 70 % justo en el objetivo", () => {
    expect(orderAgeLevel(8, 8)).toBe(70);
    expect(orderAgeLevel(4, 8)).toBe(35);
    expect(orderAgeLevel(10, 10)).toBe(70);
  });
  it("rebasa linealmente y se detiene en 100 %", () => {
    expect(orderAgeLevel(9, 8)).toBe(78);
    expect(orderAgeLevel(12, 8)).toBe(100);
    expect(orderAgeLevel(60, 8)).toBe(100);
  });
  it("nunca baja al subir la edad", () => {
    let prev = -1;
    for (let age = 0; age <= 30; age += 0.5) {
      const level = orderAgeLevel(age, 10);
      expect(level).toBeGreaterThanOrEqual(prev);
      expect(level).toBeLessThanOrEqual(100);
      prev = level;
    }
  });
});

describe("orderAgeBand", () => {
  it("separa tranquila, tibia y atrasada", () => {
    expect(orderAgeBand(2, 10)).toBe("calm");
    expect(orderAgeBand(5, 10)).toBe("warm");
    expect(orderAgeBand(10, 10)).toBe("warm");
    expect(orderAgeBand(10.1, 10)).toBe("late");
  });
});
