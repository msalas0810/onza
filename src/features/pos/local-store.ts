"use client";
import { useSyncExternalStore } from "react";

/** Preferencias del dispositivo (caja elegida, favoritos). No guarda nada sensible: solo ids de la propia caja y conteos. */
const EVENT = "onza-pos-store";
const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
};

export function useStored(key: string): string {
  return useSyncExternalStore(subscribe, () => window.localStorage.getItem(key) ?? "", () => "");
}

export function writeStored(key: string, value: string) {
  window.localStorage.setItem(key, value);
  window.dispatchEvent(new Event(EVENT));
}
