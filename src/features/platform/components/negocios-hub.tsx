"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Notice, ButtonLink } from "@/components/ui/primitives";
import { ORG_STATUS, VENUE_STATUS } from "../types";
import type { TrashRow } from "../admin-types";
import { DataTable, type Column, type Row } from "./data-table";
import { usePlatformApi } from "./platform-api";
import { NewVenueForm } from "./venue-panels";
import { RowMenu } from "./row-menu";
import { TrashPanel, type TrashOrg, type TrashVenue } from "./trash-panel";
import { duplicateVenue, trashOrgs, trashVenues } from "./negocios-actions";
import { manageBusinessHref } from "../manage-business";
import { listGaps } from "../readiness";
import styles from "./platform.module.css";

export type VenueItem = { id: string; name: string; slug: string; organization: string | null; organization_id: string | null; publication_status: string; suspended: boolean; directory_visible: boolean; open_state: string; paused: boolean };
export type OrgItem = { id: string; name: string; slug: string; country: string; plan: string; status: string; is_demo: boolean; venues: number; members: number; orders_30d: number; created_at: string };
type Pending = { kind: "venues" | "orgs"; items: { id: string; name: string }[] };

const venueColumns: Column[] = [
  { key: "name", label: "Local", hrefKey: "href", subKey: "path" },
  { key: "organization", label: "Empresa", hrefKey: "org_href", filter: true },
  { key: "state", label: "Estado", type: "badge", labels: { ...VENUE_STATUS, suspended: "Suspendido" }, tones: { published: "ok", suspended: "warn" }, filter: true },
  { key: "directory", label: "Directorio", filter: true },
  { key: "reception", label: "Recepción", filter: true },
  { key: "gaps", label: "Para operar", type: "badge", filter: true, toneOf: (value) => (value === "Listo" ? "ok" : "warn") },
  { key: "orders", label: "Pedidos", hrefKey: "orders_href" },
];
const orgColumns: Column[] = [
  { key: "name", label: "Empresa", hrefKey: "href", subKey: "path" },
  { key: "country", label: "País", filter: true },
  { key: "plan", label: "Plan", filter: true },
  { key: "state", label: "Estado", type: "badge", labels: Object.fromEntries(Object.entries(ORG_STATUS).map(([k, v]) => [k, v.label])), tones: Object.fromEntries(Object.entries(ORG_STATUS).map(([k, v]) => [k, v.tone])), filter: true },
  { key: "venues", label: "Locales", type: "number" },
  { key: "members", label: "Personas", type: "number" },
  { key: "orders_30d", label: "Pedidos 30 d", type: "number", hrefKey: "orders_href" },
];

/** Lo que la lista sabe que falta; el detalle completo (menú, horario, equipo, plano) está en la ficha del local. */
const gapsText = (v: VenueItem) => {
  const gaps = listGaps(v);
  return gaps.length ? `Falta: ${gaps.join(", ")}` : "Listo";
};

const TABS = [["locales", "Locales"], ["empresas", "Empresas"], ["papelera", "Papelera"]] as const;

/**
 * Empresas y locales: un solo lugar para listar, crear, duplicar, administrar y mover a la papelera. «Eliminar» siempre pasa por la
 * papelera (archiva/cierra) y avisa con una barra persistente que ofrece Deshacer. Borrar para siempre solo existe en la papelera.
 */
export function NegociosHub({ tab, venues, orgs, trashVenues: tv, trashOrgs: to, deleted, orgOptions, openNew }: {
  tab: "locales" | "empresas" | "papelera"; venues: VenueItem[]; orgs: OrgItem[]; trashVenues: TrashVenue[]; trashOrgs: TrashOrg[]; deleted: TrashRow[];
  orgOptions: { id: string; name: string }[]; openNew: boolean;
}) {
  const api = usePlatformApi();
  const router = useRouter();
  const [panel, setPanel] = useState(openNew);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const trashCount = tv.length + to.length + deleted.length;

  const venueRows: Row[] = venues.map((v) => ({
    id: v.id, name: v.name, path: `/v/${v.slug}`, href: `/admin/establecimientos/${v.id}`, organization: v.organization ?? "Sin empresa",
    org_href: v.organization_id ? `/admin/empresas/${v.organization_id}` : null, state: v.suspended ? "suspended" : v.publication_status,
    directory: v.directory_visible ? "Sí" : "No", gaps: gapsText(v), reception: v.open_state === "open" && !v.paused ? "Recibe pedidos" : v.paused ? "En pausa" : "Cerrado",
    orders: "Ver pedidos", orders_href: `/admin/pedidos?local=${v.id}`, manage_href: manageBusinessHref({ venueId: v.id, organizationId: v.organization_id }),
  }));
  const orgRows: Row[] = orgs.map((o) => ({
    id: o.id, name: o.name, path: `/${o.slug}${o.is_demo ? " · demo" : ""}`, href: `/admin/empresas/${o.id}`, country: o.country, plan: o.plan, state: o.status,
    venues: o.venues, members: o.members, orders_30d: o.orders_30d, orders_href: `/admin/pedidos?empresa=${o.id}`, manage_href: manageBusinessHref({ organizationId: o.id }),
  }));

  async function confirmPending() {
    if (!pending) return;
    setBusy(true);
    setError("");
    const r = pending.kind === "venues" ? await trashVenues(api, pending.items) : await trashOrgs(api, pending.items);
    setBusy(false);
    setPending(null);
    if (!r.ok) setError(r.message);
    router.refresh();
  }
  async function duplicate(id: string, name: string) {
    setBusy(true);
    setError("");
    const r = await duplicateVenue(api, { id, name });
    setBusy(false);
    if (!r.ok) setError(r.message);
    router.refresh();
  }

  return (
    <div className={styles.stack}>
      <div className={styles.head}>
        <h1 className="title-dot">Empresas y locales</h1>
        <div className={styles.actions}>
          <ButtonLink href="/admin/nueva-empresa">+ Nueva empresa</ButtonLink>
          <Button type="button" variant="secondary" aria-expanded={panel} onClick={() => setPanel((p) => !p)}>+ Nuevo local</Button>
        </div>
      </div>
      <nav className={styles.tabs} aria-label="Secciones de Empresas y locales">
        {TABS.map(([k, label]) => (
          <Link key={k} href={`/admin/negocios?tab=${k}`} aria-current={k === tab ? "page" : undefined}>
            {label}{k === "locales" ? ` (${venues.length})` : k === "empresas" ? ` (${orgs.length})` : trashCount ? ` (${trashCount})` : ""}
          </Link>
        ))}
      </nav>

      {panel && (
        <section className={styles.card} aria-label="Nuevo local">
          <div className={styles.actions} style={{ justifyContent: "space-between" }}>
            <h2 style={{ margin: 0 }}>Nuevo local</h2>
            <Button type="button" variant="quiet" size="sm" onClick={() => setPanel(false)}>Cerrar</Button>
          </div>
          {orgOptions.length === 0 ? (
            <p className={styles.muted}>Todavía no hay empresas activas. <Link href="/admin/nueva-empresa">Cree una empresa</Link> y su primer local en un solo paso.</p>
          ) : (
            <NewVenueForm organizations={orgOptions} onDone={() => { setPanel(false); router.refresh(); }} />
          )}
        </section>
      )}

      {error && <Notice tone="danger" title="No se pudo completar">{error}</Notice>}
      {pending && (
        <div className={styles.card} role="alertdialog" aria-labelledby="confirm-title" data-tone="warn">
          <div className={styles.stack}>
            <strong id="confirm-title">
              ¿Mover {pending.items.length === 1 ? `«${pending.items[0].name}»` : `${pending.items.length} ${pending.kind === "venues" ? "locales" : "empresas"}`} a la papelera?
            </strong>
            <p className={styles.muted} style={{ margin: 0 }}>
              {pending.kind === "venues"
                ? "Dejan de verse y de recibir pedidos. Se conserva todo (personal, menú, plano y pedidos) y se restauran cuando quiera, desde la papelera o con Deshacer."
                : "La empresa queda cerrada y deja de operar. Sus locales y datos siguen ahí. Se restaura cuando quiera, desde la papelera o con Deshacer."}
            </p>
            <div className={styles.actions}>
              <Button variant="danger" loading={busy} onClick={confirmPending}>Mover a la papelera</Button>
              <Button variant="secondary" onClick={() => setPending(null)}>Cancelar</Button>
            </div>
          </div>
        </div>
      )}

      {tab === "locales" && (
        <>
          <DataTable id="l" columns={venueColumns} rows={venueRows} exportName="locales" empty="No hay locales. Cree el primero con «+ Nuevo local»." selectable
            rowActions={(r) => (
              <>
                <ButtonLink variant="secondary" size="sm" href={String(r.manage_href)}>Administrar</ButtonLink>
                <RowMenu label={`Más acciones de ${String(r.name)}`}>
                  <Link href={String(r.href)}>Ficha y qué falta</Link>
                  <button type="button" disabled={busy} onClick={() => duplicate(String(r.id), String(r.name))}>Duplicar</button>
                  <button type="button" className="danger" disabled={busy} onClick={() => setPending({ kind: "venues", items: [{ id: String(r.id), name: String(r.name) }] })}>Eliminar</button>
                </RowMenu>
              </>
            )}
            bulk={(rows, clear) => (
              <Button type="button" variant="danger" size="sm" onClick={() => { setPending({ kind: "venues", items: rows.map((r) => ({ id: String(r.id), name: String(r.name) })) }); clear(); }}>Mover a la papelera</Button>
            )} />
          <p className={styles.muted}>«Eliminar» manda el local a la <Link href="/admin/negocios?tab=papelera">papelera</Link>: no se pierde nada y se recupera con un clic.</p>
        </>
      )}
      {tab === "empresas" && (
        <>
          <DataTable id="e" columns={orgColumns} rows={orgRows} exportName="empresas" empty="No hay empresas. Cree la primera con «+ Nueva empresa»." selectable
            rowActions={(r) => (
              <>
                <ButtonLink variant="secondary" size="sm" href={String(r.manage_href)}>Administrar</ButtonLink>
                <RowMenu label={`Más acciones de ${String(r.name)}`}>
                  <Link href={String(r.href)}>Ficha</Link>
                  <button type="button" className="danger" disabled={busy} onClick={() => setPending({ kind: "orgs", items: [{ id: String(r.id), name: String(r.name) }] })}>Eliminar</button>
                </RowMenu>
              </>
            )}
            bulk={(rows, clear) => (
              <Button type="button" variant="danger" size="sm" onClick={() => { setPending({ kind: "orgs", items: rows.map((r) => ({ id: String(r.id), name: String(r.name) })) }); clear(); }}>Mover a la papelera</Button>
            )} />
        </>
      )}
      {tab === "papelera" && <TrashPanel venues={tv} orgs={to} deleted={deleted} />}
    </div>
  );
}
