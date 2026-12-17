import { ButtonLink } from "@/components/ui/primitives";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentAccount } from "@/lib/account";
import { staffHome } from "@/features/team/server/staff-home";
import { loadPanel } from "@/lib/platform/panel-session";
import { PanelShell } from "@/features/platform/components/panel-shell";
import { formatCrc, type PanelSummary } from "@/features/platform/types";
import styles from "@/features/platform/components/platform.module.css";
import { DayBars } from "@/features/platform/components/day-bars";

export const dynamic = "force-dynamic";
const STATUS_LABELS: Record<string, string> = { queued: "En cola", preparing: "Preparando", ready: "Listo", delivered: "Entregado", canceled: "Cancelado", expired: "Vencido", uncollected: "No retirado", pending_authorization: "Por autorizar" };
// En el orden del recorrido de un pedido, separando lo que sigue abierto de lo que ya cerró.
const STATUS_GROUPS: [string, string[]][] = [
  ["En curso", ["pending_authorization", "queued", "preparing", "ready"]],
  ["Cerrados", ["delivered", "uncollected", "expired", "canceled"]],
];
const LIVE_FILTERS = new Set(["queued", "preparing", "ready"]);
const PERIOD_LABELS: Record<number, string> = { 1: "Hoy", 7: "Últimos 7 días", 30: "Últimos 30 días" };

export default async function Page({ searchParams }: { searchParams: Promise<{ empresa?: string; local?: string; dias?: string }> }) {
  const sp = await searchParams;
  const { db, orgs, org, venue } = await loadPanel("/panel", sp);
  // Los roles operativos (empleado, cocina) no ven el resumen de la empresa: `org_summary` no los admite y daría error.
  if (org && ["staff", "kitchen"].includes(org.role)) redirect(await staffHome(undefined, "admin"));
  if (!org) {
    // Empleados y administradores de un local sin empresa entran por la misma puerta: van a su barra o a su administración.
    const { account } = await currentAccount();
    if (account.kind === "staff") redirect(await staffHome(undefined, "admin"));
  }
  if (!org)
    return (
      <div className={styles.auth}><div className={styles.authBox}><h1 className="title-dot">Panel de empresa</h1><p>Su cuenta no pertenece a ninguna empresa. Pida una invitación a quien administra la suya.</p></div></div>
    );
  const days = [1, 7, 30].includes(Number(sp.dias)) ? Number(sp.dias) : 7;
  const { data, error } = await db.rpc("org_summary", { input: { organizationId: org.organization_id, venueId: venue?.id ?? "", days } });
  if (error) throw new Error(error.message);
  const s = data as unknown as PanelSummary;
  const base = `empresa=${org.organization_id}${venue ? `&local=${venue.id}` : ""}`;
  return (
    <PanelShell active="resumen" orgs={orgs} org={org} venueId={venue?.id}>
      <div className={styles.head}><h1 className="title-dot">Resumen{venue ? ` · ${venue.name}` : ""}</h1></div>
      <p className={`${styles.muted} ${styles.periodNote}`}>{PERIOD_LABELS[days]} · {venue ? venue.name : "todos los locales"} · montos en colones de pedidos entregados. Cada día cuenta la noche operativa (de 06:00 a 06:00, hora de Costa Rica).</p>
      <nav className="chips" aria-label="Período">
        {[[1, "Hoy"], [7, "7 días"], [30, "30 días"]].map(([d, label]) => <Link key={d} className="chip" href={`/panel?${base}&dias=${d}`} aria-current={d === days}>{label}</Link>)}
      </nav>
      <div className={styles.cards}>
        <div className={styles.card}><span className={styles.muted}>Pedidos</span><strong>{s.orders}</strong></div>
        <div className={styles.card}><span className={styles.muted}>Entregados</span><strong>{s.delivered}</strong></div>
        <div className={styles.card}><span className={styles.muted}>Ventas entregadas</span><strong>{formatCrc(s.total_minor)}</strong></div>
        <div className={styles.card}><span className={styles.muted}>Locales</span><strong>{s.venues}</strong></div>
      </div>
      {s.orders === 0 ? (
        <p className={styles.muted}>Sin pedidos {days === 1 ? "hoy" : `en los últimos ${days} días`}{venue ? ` en ${venue.name}` : ""}. Cuando entren, acá vas a ver cuántos por día y en qué estado.</p>
      ) : (
        <>
          {days > 1 && (
            <>
              <h2>Pedidos por día</h2>
              <DayBars data={s.by_day} days={days} />
            </>
          )}
          <h2>Por estado</h2>
          <div className={styles.statusGroups}>
            {STATUS_GROUPS.map(([title, keys]) => (
              <section key={title} aria-label={title}>
                <h3>{title}</h3>
                <ul>
                  {keys.filter((k) => (s.by_status[k] ?? 0) > 0 || k !== "pending_authorization").map((k) => {
                    const n = s.by_status[k] ?? 0;
                    const label = STATUS_LABELS[k] ?? k;
                    // Con un local elegido, lo que sigue en curso abre su lista en la operación del local (la pestaña Pedidos filtra esos tres).
                    return (
                      <li key={k}>
                        {venue && n > 0 && LIVE_FILTERS.has(k) ? (
                          <Link href={`/admin/${venue.id}?tab=pedidos&estado=${k}`} aria-label={`${label}: ${n}. Ver pedidos`}><span>{label}</span><strong>{n}</strong></Link>
                        ) : (
                          <><span>{label}</span><strong>{n}</strong></>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
      {venue && ["owner", "admin", "venue_manager", "ops_manager", "cashier", "kitchen", "staff"].includes(org.role) && (
        <p><ButtonLink variant="secondary" href={`/admin/${venue.id}`}>Abrir la operación del local</ButtonLink></p>
      )}
    </PanelShell>
  );
}
