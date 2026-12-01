"use client";

import { useEffect } from "react";
import Lenis from "lenis";
import { gsap, ScrollTrigger } from "./gsap";

// Isla sin interfaz: activa el scroll suave de Lenis en todo el sitio.
// Con "reducir movimiento" activo no se crea Lenis y el scroll queda nativo.
export function SmoothScroll() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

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

    return () => {
      window.removeEventListener("load", refresh);
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, []);

  return null;
}
