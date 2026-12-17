"use client";
import { useCallback, useSyncExternalStore } from "react";

/**
 * Coincidencia de una media query en el cliente. En el servidor (y al hidratar) devuelve `fallback`; después se ajusta sola.
 * Sirve para decidir *qué* se muestra (no solo cómo), algo que el CSS no puede hacer sin duplicar el contenido.
 */
export function useMediaQuery(query: string, fallback = false) {
  const subscribe = useCallback(
    (callback: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", callback);
      return () => list.removeEventListener("change", callback);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => fallback,
  );
}
