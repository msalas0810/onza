"use client";

import { useEffect } from "react";

// Isla sin interfaz: activa el scroll suave de Lenis con mouse o trackpad.
// Lenis no suaviza el toque (syncTouch apagado), así que en teléfonos no se descarga: GSAP y Lenis
// salen del JavaScript inicial de todas las pantallas y se cargan después de hidratar, solo en escritorio.
// Con "reducir movimiento" activo no se crea Lenis y el scroll queda nativo.
export function SmoothScroll() {
  useEffect(() => {
    const media = window.matchMedia;
    if (media("(prefers-reduced-motion: reduce)").matches) return;
    if (!media("(pointer: fine)").matches) return;

    let cancelled = false;
    let cleanup: (() => void) | undefined;

    void Promise.all([import("lenis"), import("./gsap")]).then(
      ([{ default: Lenis }, { gsap, ScrollTrigger }]) => {
        if (cancelled) return;
        const lenis = new Lenis();

        // ScrollTrigger lee la posición de Lenis, no la del navegador.
        lenis.on("scroll", ScrollTrigger.update);

        // Un solo bucle de animación: el ticker de GSAP mueve a Lenis.
        // gsap.ticker entrega segundos; Lenis.raf espera milisegundos.
        const tick = (time: number) => lenis.raf(time * 1000);
        gsap.ticker.add(tick);
        gsap.ticker.lagSmoothing(0);

        // Las posiciones cambian cuando cargan fuentes e imágenes.
        const refresh = () => ScrollTrigger.refresh();
        window.addEventListener("load", refresh);
        void document.fonts?.ready.then(refresh);

        cleanup = () => {
          window.removeEventListener("load", refresh);
          gsap.ticker.remove(tick);
          lenis.destroy();
        };
      },
    );

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  return null;
}
