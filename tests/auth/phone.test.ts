import { describe, expect, it } from "vitest";
import { maskPhone, normalizePhone } from "@/lib/auth/phone";

describe("números para el acceso por SMS", () => {
  it("Costa Rica: 8 dígitos de móvil, con o sin espacios, guiones o el prefijo pegado", () => {
    expect(normalizePhone("+506", "8888-7777")).toBe("+50688887777");
    expect(normalizePhone("+506", "6012 3456")).toBe("+50660123456");
    expect(normalizePhone("+506", "+506 8888 7777")).toBe("+50688887777");
    expect(normalizePhone("+506", "50688887777")).toBe("+50688887777");
  });
  it("rechaza fijos, números cortos o largos de Costa Rica", () => {
    for (const bad of ["2222 3333", "8888777", "888877776", "", "abc"]) expect(normalizePhone("+506", bad), bad).toBeNull();
  });
  it("admite números internacionales en E.164", () => {
    expect(normalizePhone("+1", "(415) 555-0100")).toBe("+14155550100");
    expect(normalizePhone("+34", "612 345 678")).toBe("+34612345678");
    expect(normalizePhone("+1", "123")).toBeNull();
    expect(normalizePhone("506", "88887777")).toBeNull();
  });
  it("muestra el número de Costa Rica de forma legible", () => {
    expect(maskPhone("+50688887777")).toBe("+506 8888-7777");
    expect(maskPhone("+14155550100")).toBe("+14155550100");
  });
});
