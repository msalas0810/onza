"use client";
import { useSyncExternalStore } from "react";
import type { Product, Venue } from "@/features/catalog/server/queries";
export type CartItem = {
  productId: string;
  name: string;
  priceMinor: number;
  version: number;
  quantity: number;
};
export type Cart = {
  venueId: string;
  venueName: string;
  venueSlug: string;
  pickupLabel: string;
  items: CartItem[];
};
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
export function parseCart(raw: string): Cart | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (
      !record(value) ||
      typeof value.venueId !== "string" ||
      typeof value.venueName !== "string" ||
      typeof value.venueSlug !== "string" ||
      !Array.isArray(value.items) ||
      value.items.length > 20
    )
      return null;
    const items: CartItem[] = [];
    for (const item of value.items) {
      if (
        !record(item) ||
        typeof item.productId !== "string" ||
        typeof item.name !== "string" ||
        typeof item.priceMinor !== "number" ||
        !Number.isSafeInteger(item.priceMinor) ||
        item.priceMinor < 0 ||
        typeof item.version !== "number" ||
        !Number.isSafeInteger(item.version) ||
        item.version < 1 ||
        typeof item.quantity !== "number" ||
        !Number.isInteger(item.quantity) ||
        item.quantity < 1 ||
        item.quantity > 10
      )
        return null;
      items.push({
        productId: item.productId,
        name: item.name,
        priceMinor: item.priceMinor,
        version: item.version,
        quantity: item.quantity,
      });
    }
    return {
      venueId: value.venueId,
      venueName: value.venueName,
      venueSlug: value.venueSlug,
      pickupLabel:
        typeof value.pickupLabel === "string"
          ? value.pickupLabel
          : "Barra principal",
      items,
    };
  } catch {
    return null;
  }
}
const baseKey = "onza-cart-draft";
const change = "onza-cart-change";
/**
 * Identificador opaco de la cuenta activa (id de usuario): el carrito de cada cuenta vive en su propia clave, de modo que
 * otra cuenta en el mismo dispositivo nunca lo ve. Lo fija el layout (servidor) antes de renderizar los consumidores.
 */
let scope = "";
export function setCartScope(id: string | null) {
  scope = id ?? "";
}
const storageKey = () => (scope ? `${baseKey}:${scope}` : `${baseKey}:anon`);
/** Clave del carrito de una cuenta (para pruebas y para limpiar datos locales al cerrar sesión). */
export const cartStorageKey = (id: string | null) =>
  id ? `${baseKey}:${id}` : `${baseKey}:anon`;
/**
 * Un invitado que entra con Google conserva su carrito: pasa a la clave de su cuenta nueva, salvo que esa cuenta ya tenga uno
 * (entonces manda el de la cuenta y el del invitado se descarta). Solo mueve datos locales del propio dispositivo.
 */
const guestCartKey = "onza-cart-from";
/**
 * Antes de un ingreso que sale de la página (Apple o el enlace de confirmación del correo), recuerda de qué invitado es el
 * carrito de este dispositivo. Al volver con la cuenta, `adoptRememberedCart` lo traslada. Vence en un día.
 */
export function rememberGuestCart(guestId: string | null) {
  if (!guestId) return;
  try {
    localStorage.setItem(guestCartKey, JSON.stringify({ id: guestId, at: Date.now() }));
  } catch {
    /* Sin almacenamiento. */
  }
}
export function adoptRememberedCart(toId: string | null) {
  if (!toId) return;
  try {
    const value = JSON.parse(localStorage.getItem(guestCartKey) ?? "null") as { id?: unknown; at?: unknown } | null;
    if (!value || typeof value.id !== "string" || typeof value.at !== "number") return;
    if (Date.now() - value.at > 24 * 60 * 60 * 1000) return localStorage.removeItem(guestCartKey);
    if (value.id === toId) return; // Sigue siendo el mismo invitado: nada que trasladar todavía.
    localStorage.removeItem(guestCartKey);
    adoptCart(value.id, toId);
  } catch {
    /* Sin almacenamiento. */
  }
}
export function adoptCart(fromId: string | null, toId: string | null) {
  if (!fromId || !toId || fromId === toId) return;
  try {
    const from = cartStorageKey(fromId);
    const draft = localStorage.getItem(from);
    if (draft && !localStorage.getItem(cartStorageKey(toId))) localStorage.setItem(cartStorageKey(toId), draft);
    localStorage.removeItem(from);
    window.dispatchEvent(new Event(change));
  } catch {
    /* Sin almacenamiento: el carrito simplemente no se traslada. */
  }
}
function subscribe(callback: () => void) {
  window.addEventListener(change, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(change, callback);
    window.removeEventListener("storage", callback);
  };
}
function snapshot() {
  try {
    return localStorage.getItem(storageKey()) ?? "";
  } catch {
    return "";
  }
}
export function readCart(): Cart | null {
  try {
    const raw = snapshot();
    return raw ? parseCart(raw) : null;
  } catch {
    return null;
  }
}
export function writeCart(cart: Cart | null) {
  if (cart && cart.items.length)
    localStorage.setItem(storageKey(), JSON.stringify(cart));
  else localStorage.removeItem(storageKey());
  window.dispatchEvent(new Event(change));
}
export function useCart() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => "");
  try {
    return raw ? parseCart(raw) : null;
  } catch {
    return null;
  }
}
export function addProduct(
  product: Product,
  venue: Venue,
  quantity = 1,
  replace = false,
) {
  const old = readCart();
  if (old && old.venueId !== venue.id && !replace) return false;
  const cart =
    old?.venueId === venue.id
      ? old
      : {
          venueId: venue.id,
          venueName: venue.name,
          venueSlug: venue.slug,
          pickupLabel: venue.pickup_label,
          items: [],
        };
  const found = cart.items.find((item) => item.productId === product.id);
  if (found) {
    found.quantity = Math.min(10, found.quantity + quantity);
    found.version = product.version;
    found.priceMinor = product.price_minor;
  } else
    cart.items.push({
      productId: product.id,
      name: product.name,
      priceMinor: product.price_minor,
      version: product.version,
      quantity,
    });
  writeCart(cart);
  return true;
}
export function cartTotal(cart: Cart | null) {
  return (
    cart?.items.reduce(
      (total, item) => total + item.priceMinor * item.quantity,
      0,
    ) ?? 0
  );
}
export function setProductQuantity(productId: string, quantity: number) {
  const cart = readCart();
  if (!cart || !Number.isInteger(quantity) || quantity < 0 || quantity > 10)
    return;
  writeCart({
    ...cart,
    items: cart.items
      .map((item) =>
        item.productId === productId ? { ...item, quantity } : item,
      )
      .filter((item) => item.quantity > 0),
  });
}
