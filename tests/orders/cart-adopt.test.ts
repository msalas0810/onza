import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { adoptCart, cartStorageKey } from "@/features/orders/cart-store";

const values = new Map<string, string>();
beforeEach(() => {
  values.clear();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
  vi.stubGlobal("window", new EventTarget());
});
afterEach(() => vi.unstubAllGlobals());

it("el invitado que entra con Google conserva su carrito en la cuenta nueva", () => {
  values.set(cartStorageKey("guest"), '{"venueId":"a"}');
  adoptCart("guest", "account");
  expect(values.get(cartStorageKey("account"))).toBe('{"venueId":"a"}');
  expect(values.has(cartStorageKey("guest"))).toBe(false);
});

it("si la cuenta ya tenía un carrito, manda el de la cuenta y se descarta el del invitado", () => {
  values.set(cartStorageKey("guest"), '{"venueId":"guest"}');
  values.set(cartStorageKey("account"), '{"venueId":"mine"}');
  adoptCart("guest", "account");
  expect(values.get(cartStorageKey("account"))).toBe('{"venueId":"mine"}');
  expect(values.has(cartStorageKey("guest"))).toBe(false);
});

it("sin invitado, sin cuenta o con la misma cuenta no toca nada", () => {
  values.set(cartStorageKey("x"), "x");
  adoptCart(null, "account");
  adoptCart("x", null);
  adoptCart("x", "x");
  expect([...values.keys()]).toEqual([cartStorageKey("x")]);
});
