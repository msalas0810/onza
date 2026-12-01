import type { ReactNode } from "react";
import { PlatformApiProvider } from "./platform-api";
import { AdminNav } from "./admin-nav";
import { AdminHeader, type Crumb } from "./admin-header";
import { ChangeNotice } from "./change-notice";
import Link from "next/link";
import { navGroupOf, navItem, type PlatformSection } from "../nav";
import styles from "./platform.module.css";

export type { PlatformSection } from "../nav";

/**
 * Marco del Mega Admin (solo lo ven páginas que ya pasaron la comprobación del operador): barra lateral permanente, encabezado global
 * (atrás/adelante, búsqueda, deshacer/rehacer y migas) y espacio de trabajo. `trail` agrega migas después de la sección.
 */
export function PlatformShell({ active, email, trail = [], children }: { active: PlatformSection; email?: string; trail?: Crumb[]; children: ReactNode }) {
  const item = navItem(active);
  const group = navGroupOf(active);
  const crumbs: Crumb[] = [{ label: "Mega Admin", href: "/admin" }, ...(group && group.label !== "Inicio" ? [{ label: group.label }] : []), ...(item ? [{ label: item.label, href: item.href }] : []), ...trail];
  return (
    <PlatformApiProvider>
      <div className={styles.shell}>
        <aside className={styles.side}>
          <div className={styles.brandRow}>
            <Link href="/admin" className={styles.brandLink} aria-label="Onza Mega Admin: ir al Panel">Onza · Mega Admin</Link>
            {email && <span className={styles.muted}>{email}</span>}
          </div>
          <AdminNav active={active} />
        </aside>
        <div className={styles.work}>
          <AdminHeader trail={crumbs} />
          <ChangeNotice />
          <main className={styles.main} id="contenido">{children}</main>
        </div>
      </div>
    </PlatformApiProvider>
  );
}
