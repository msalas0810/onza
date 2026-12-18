import { ButtonLink } from "@/components/ui/primitives";
import Link from "next/link";
import { formatCrc, ORG_STATUS, type Overview } from "../types";
import styles from "./platform.module.css";
import { DayBars } from "./day-bars";

export function OverviewView({ data, trashCount = 0 }: { data: Overview; trashCount?: number }) {
  // Días del período, para que un día sin pedidos se vea como cero (el servidor solo manda los días con pedidos).
  const span = Math.round((Date.parse(data.period.to) - Date.parse(data.period.from)) / 86_400_000) + 1;
  const days = Number.isFinite(span) ? Math.min(90, Math.max(1, span)) : 30;
  const cards: [string, string | number, string?][] = [
    ["Empresas", data.organizations.total, `${data.organizations.active} activas · ${data.organizations.suspended} suspendidas`],
    ["Establecimientos", data.venues.total, `${data.venues.published} publicados · ${data.venues.draft} pendientes`],
    ["Pedidos del período", data.orders.count, `${data.orders.delivered} entregados`],
    ["Ventas entregadas", formatCrc(data.orders.total_minor)],
  ];
  // Lo que impide que un local opere o que el equipo de Onza debería resolver hoy, con el atajo para hacerlo.
  const attention: { key: string; count: number; text: string; fix: string; href: string }[] = [];
  if (data.venues.without_organization > 0)
    attention.push({
      key: "no-org",
      count: data.venues.without_organization,
      text: data.venues.without_organization === 1 ? "local sin empresa: no tiene equipo ni administrador" : "locales sin empresa: no tienen equipo ni administrador",
      fix: "Asignar empresa",
      href: "/admin/negocios",
    });
  if (data.venues.draft > 0)
    attention.push({
      key: "draft",
      count: data.venues.draft,
      text: data.venues.draft === 1 ? "local en borrador: todavía no se ve" : "locales en borrador: todavía no se ven",
      fix: "Revisar qué falta",
      href: "/admin/negocios",
    });
  if (trashCount > 0)
    attention.push({
      key: "trash",
      count: trashCount,
      text: trashCount === 1 ? "elemento en la papelera" : "elementos en la papelera",
      fix: "Restaurar o borrar",
      href: "/admin/negocios?tab=papelera",
    });
  return (
    <div className={styles.overview}>
      <div className={styles.head}>
        <h1 className="title-dot">Panel</h1>
        <span className={styles.muted}>Del {data.period.from} al {data.period.to}</span>
      </div>
      {attention.length > 0 && (
        <section className={styles.attention} aria-labelledby="attention-title">
          <h2 id="attention-title">Requiere atención</h2>
          <ul>
            {attention.map((item) => (
              <li key={item.key}>
                <span className={styles.attentionCount}>{item.count}</span>
                <span>{item.text}</span>
                <Link href={item.href}>{item.fix}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <dl className={styles.kpis}>
        {cards.map(([label, value, hint]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
            {hint && <span>{hint}</span>}
          </div>
        ))}
      </dl>
      <nav className={styles.actions} aria-label="Atajos">
        <ButtonLink href="/admin/nueva-empresa">+ Nueva empresa</ButtonLink>
        <ButtonLink variant="secondary" href="/admin/negocios?nuevo=local">+ Nuevo local</ButtonLink>
        <ButtonLink variant="secondary" href="/admin/pedidos">Ver pedidos</ButtonLink>
        <ButtonLink variant="secondary" href="/admin/finanzas">Finanzas</ButtonLink>
        <ButtonLink variant="secondary" href="/admin/negocios?tab=papelera">Papelera{trashCount ? ` (${trashCount})` : ""}</ButtonLink>
      </nav>
      <h2>Pedidos por día</h2>
      <DayBars data={data.by_day} days={days} end={data.period.to} />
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
