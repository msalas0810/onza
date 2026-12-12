import Link from "next/link";
import type { ReactNode } from "react";
import type { PanelOrg } from "../types";
import { PanelMenu } from "./panel-menu";
import styles from "./platform.module.css";

const NAV = [
  { id: "resumen", path: "/panel", label: "Resumen", group: "General" },
  { id: "caja", path: "/panel/caja", label: "Caja y turnos", group: "Operación" },
  { id: "horarios", path: "/panel/horarios", label: "Horarios y servicio", group: "Operación" },
  { id: "menu", path: "/panel/menu", label: "Menú", group: "Productos" },
  { id: "inventario", path: "/panel/inventario", label: "Inventario", group: "Productos" },
  { id: "insumos", path: "/panel/insumos", label: "Insumos y recetas", group: "Productos" },
  { id: "ventas", path: "/panel/ventas", label: "Ventas y finanzas", group: "Finanzas" },
  { id: "clientes", path: "/panel/clientes", label: "Clientes", group: "Crecimiento" },
  { id: "personal", path: "/panel/personal", label: "Personal", group: "Administración" },
] as const;
const GROUPS = ["General", "Operación", "Productos", "Finanzas", "Crecimiento", "Administración"] as const;
export type PanelSection = (typeof NAV)[number]["id"];

/** Marco del panel de empresa: selector de empresa y de local, y navegación. El rol decide qué opciones se ven. */
export function PanelShell({ active, orgs, org, venueId, children }: { active: PanelSection; orgs: PanelOrg[]; org: PanelOrg; venueId?: string; children: ReactNode }) {
  const can = (id: PanelSection) => (id === "insumos" ? ["owner", "admin", "venue_manager", "ops_manager", "analyst"].includes(org.role) : id === "caja" ? ["owner", "admin", "venue_manager", "ops_manager", "cashier", "analyst"].includes(org.role) : id === "personal" ? ["owner", "admin"].includes(org.role) : id === "horarios" ? ["owner", "admin", "venue_manager", "ops_manager"].includes(org.role) : id === "clientes" || id === "ventas" ? ["owner", "admin", "ops_manager", "analyst", "venue_manager"].includes(org.role) : true);
  const qs = (extra: Record<string, string | undefined> = {}) => {
    const p = new URLSearchParams({ empresa: org.organization_id, ...(venueId ? { local: venueId } : {}), ...extra } as Record<string, string>);
    for (const [k, v] of Object.entries(extra)) if (v === undefined) p.delete(k);
    return p.toString();
  };
  return (
    <div className={styles.shell}>
      <aside className={styles.side}>
        <h1>{org.name}</h1>
        <PanelMenu>
        {org.status !== "active" && <p role="status" className={styles.badge} data-tone="warn">Empresa suspendida: solo lectura</p>}
        {orgs.length > 1 && (
          <nav aria-label="Empresas" className={styles.nav}>
            {orgs.map((o) => <Link key={o.organization_id} href={`/panel?empresa=${o.organization_id}`} aria-current={o.organization_id === org.organization_id ? "true" : undefined}>{o.name}</Link>)}
          </nav>
        )}
        {org.venues.length > 1 && (
        <nav aria-label="Local" className={styles.nav}>
          <Link href={`/panel${active === "resumen" ? "" : NAV.find((n) => n.id === active)?.path.replace("/panel", "")}?${qs({ local: undefined })}`} aria-current={!venueId ? "true" : undefined}>Todos los locales</Link>
          {org.venues.map((v) => <Link key={v.id} href={`${NAV.find((n) => n.id === active)?.path}?${qs({ local: v.id })}`} aria-current={v.id === venueId ? "true" : undefined}>{v.name}</Link>)}
        </nav>
        )}
        <nav aria-label="Panel de empresa" className={styles.nav}>
          {GROUPS.map((g) => {
            const items = NAV.filter((n) => n.group === g && can(n.id));
            if (!items.length) return null;
            return (
              <div key={g} role="group" aria-label={g} className={styles.navGroup}>
                <p className={styles.navLabel}>{g}</p>
                {items.map((n) => <Link key={n.id} href={`${n.path}?${qs()}`} aria-current={n.id === active ? "page" : undefined}>{n.label}</Link>)}
              </div>
            );
          })}
        </nav>
        </PanelMenu>
      </aside>
      <main className={styles.main}>{children}</main>
    </div>
  );
}
