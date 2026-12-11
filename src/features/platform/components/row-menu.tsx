"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { MoreHorizontal } from "lucide-react";

/**
 * Acciones secundarias de una fila (Ficha, Duplicar, Eliminar) detrás de un solo botón: la fila deja una acción principal
 * a la vista y el resto se encuentra en un lugar fijo. Se cierra con Escape, al tocar afuera o al elegir una acción.
 */
export function RowMenu({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (event: Event) => {
      const el = ref.current;
      if (el?.open && event.target instanceof Node && !el.contains(event.target)) el.open = false;
    };
    const escape = (event: KeyboardEvent) => {
      const el = ref.current;
      if (event.key === "Escape" && el?.open) {
        el.open = false;
        el.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  return (
    <details className="row-menu" ref={ref}>
      <summary aria-label={label}>
        <MoreHorizontal size={18} aria-hidden="true" />
      </summary>
      <div className="row-menu-list" onClick={() => ref.current?.removeAttribute("open")}>
        {children}
      </div>
    </details>
  );
}
