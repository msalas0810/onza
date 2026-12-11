"use client";

import { useEffect, useRef } from "react";

/** En pantallas angostas la tira de secciones se desplaza: deja a la vista la pestaña activa (sin animación). */
export function KeepActiveInView() {
  const marker = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const nav = marker.current?.parentElement;
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !active) return;
    const left = active.getBoundingClientRect().left - nav.getBoundingClientRect().left + nav.scrollLeft;
    nav.scrollLeft = Math.max(0, left - (nav.clientWidth - active.offsetWidth) / 2);
  }, []);
  return <span ref={marker} hidden />;
}
