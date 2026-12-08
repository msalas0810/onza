import { ButtonLink } from "@/components/ui/primitives";
import Link from "next/link";
import { formatCrc, ORG_STATUS, type Overview } from "../types";
import styles from "./platform.module.css";

export function OverviewView({ data, trashCount = 0 }: { data: Overview; trashCount?: number }) {
  const max = Math.max(1, ...data.by_day.map((d) => d.orders));
  const cards: [string, string | number, string?][] = [
    ["Empresas", data.organizations.total, `${data.organizations.active} activas · ${data.organizations.suspended} suspendidas`],
    ["Establecimientos", data.venues.total, `${data.venues.published} publicados · ${data.venues.draft} pendientes`],
    ["Pedidos del período", data.orders.count, `${data.orders.delivered} entregados`],
    ["Ventas entregadas", formatCrc(data.orders.total_minor)],
  ];
  return (
    <div>
      <div className={styles.head}>
        <h1>Panel</h1>
        <span className={styles.muted}>Del {data.period.from} al {data.period.to}</span>
      </div>
      <div className={styles.cards}>
        {cards.map(([label, value, hint]) => (
          <div key={label} className={styles.card}>
            <span className={styles.muted}>{label}</span>
            <strong>{value}</strong>
            {hint && <span className={styles.muted}>{hint}</span>}
          </div>
        ))}
      </div>
      <h2>Atajos</h2>
      <nav className={styles.actions} aria-label="Atajos">
        <ButtonLink href="/admin/nueva-empresa">+ Nueva empresa</ButtonLink>
        <ButtonLink variant="secondary" href="/admin/negocios?nuevo=local">+ Nuevo local</ButtonLink>
        <ButtonLink variant="secondary" href="/admin/pedidos">Ver pedidos</ButtonLink>
        <ButtonLink variant="secondary" href="/admin/finanzas">Finanzas</ButtonLink>
        <ButtonLink variant="secondary" href="/admin/negocios?tab=papelera">Papelera{trashCount ? ` (${trashCount})` : ""}</ButtonLink>
      </nav>
      {(data.venues.without_organization > 0 || trashCount > 0) && (
        <>
          <h2>Requiere atención</h2>
          <ul>
            {data.venues.without_organization > 0 && (
              <li>{data.venues.without_organization} locales no tienen empresa asignada. <Link href="/admin/negocios">Abrir Empresas y locales</Link> y asignarla en la pestaña Personal de cada local.</li>
            )}
            {trashCount > 0 && <li>Hay {trashCount} elementos en la <Link href="/admin/negocios?tab=papelera">papelera</Link>: restáurelos o bórrelos para siempre.</li>}
          </ul>
        </>
      )}
      <h2>Pedidos por día</h2>
      <div className={styles.bars} role="img" aria-label={`Pedidos por día: máximo ${max}`}>
        {data.by_day.map((d) => (
          <span key={d.day} title={`${d.day}: ${d.orders} pedidos`} style={{ height: `${Math.max(3, (d.orders / max) * 100)}%` }} />
        ))}
      </div>
      <h2>Actividad por empresa</h2>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead><tr><th>Empresa</th><th>Estado</th><th className={styles.num}>Establecimientos</th><th className={styles.num}>Pedidos</th><th className={styles.num}>Ventas entregadas</th></tr></thead>
          <tbody>
            {data.by_organization.length === 0 && <tr><td colSpan={5} className={styles.muted}>Todavía no hay empresas.</td></tr>}
            {data.by_organization.map((o) => (
              <tr key={o.organization_id}>
                <td><Link href={`/admin/empresas/${o.organization_id}`}>{o.name}</Link></td>
                <td><span className={styles.badge} data-tone={ORG_STATUS[o.status]?.tone}>{ORG_STATUS[o.status]?.label ?? o.status}</span></td>
                <td className={styles.num}>{o.venues}</td><td className={styles.num}>{o.orders}</td><td className={styles.num}>{formatCrc(o.total_minor)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
