"use client";
import { useSyncExternalStore } from "react";

/**
 * Reloj compartido para «hace N min» y cuentas regresivas: un solo `setInterval` por intervalo para toda la pantalla,
 * en vez de uno por fila. Todas las filas leen la misma hora y se actualizan en el mismo render.
 * No pide datos: solo vuelve a pintar.
 */
type Ticker = { now: number; listeners: Set<() => void>; timer?: ReturnType<typeof setInterval> };
const tickers = new Map<number, Ticker>();

function ticker(interval: number) {
  let t = tickers.get(interval);
  if (!t) {
    t = { now: Date.now(), listeners: new Set() };
    tickers.set(interval, t);
  }
  return t;
}

function subscribeTo(interval: number) {
  return (listener: () => void) => {
    const t = ticker(interval);
    t.listeners.add(listener);
    if (!t.timer) {
      t.now = Date.now();
      t.timer = setInterval(() => {
        t.now = Date.now();
        for (const l of t.listeners) l();
      }, interval);
    }
    return () => {
      t.listeners.delete(listener);
      if (!t.listeners.size && t.timer) {
        clearInterval(t.timer);
        t.timer = undefined;
      }
    };
  };
}

const subscribers = new Map<number, (listener: () => void) => () => void>();

/** La hora actual en milisegundos, refrescada cada `interval` ms (30 s por defecto). */
export function useNow(interval = 30_000) {
  let subscribe = subscribers.get(interval);
  if (!subscribe) {
    subscribe = subscribeTo(interval);
    subscribers.set(interval, subscribe);
  }
  const t = ticker(interval);
  return useSyncExternalStore(
    subscribe,
    () => t.now,
    () => t.now,
  );
}
