"use client";
import { Menu, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import styles from "./platform.module.css";

/** En pantallas angostas pliega la navegación del panel detrás de «Menú»; en pantallas anchas no cambia nada. */
export function PanelMenu({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={`${styles.iconBtn} ${styles.menuBtn}`} aria-expanded={open} aria-controls="panel-nav" onClick={() => setOpen((o) => !o)}>
        {open ? <X size={18} aria-hidden /> : <Menu size={18} aria-hidden />} <span>{open ? "Cerrar" : "Menú"}</span>
      </button>
      {/* Un toque en un enlace navega y cierra el menú. */}
      <div id="panel-nav" className={styles.navWrap} data-open={open || undefined} onClick={(e) => { if ((e.target as HTMLElement).closest("a")) setOpen(false); }}>
        {children}
      </div>
    </>
  );
}
