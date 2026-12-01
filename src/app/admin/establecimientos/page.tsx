import Link from "next/link";
import { requirePlatformPage } from "@/lib/platform/page-guard";
import { PlatformShell } from "@/features/platform/components/platform-shell";
import { VENUE_STATUS, type VenueRow } from "@/features/platform/types";
import { DataTable, type Column, type Row } from "@/features/platform/components/data-table";
import styles from "@/features/platform/components/platform.module.css";

export const dynamic = "force-dynamic";
const columns: Column[] = [
  { key: "name", label: "Establecimiento", hrefKey: "href", subKey: "path" },
  { key: "organization", label: "Empresa", hrefKey: "org_href", filter: true },
  { key: "status", label: "Estado", type: "badge", labels: { ...VENUE_STATUS, suspended: "Suspendido" }, tones: { published: "ok", suspended: "warn", archived: "bad" }, filter: true },
  { key: "directory", label: "Directorio", filter: true },
  { key: "reception", label: "Recepción", filter: true },
  { key: "orders", label: "Pedidos", hrefKey: "orders_href" },
];
const FILTERS = [["", "Todos"], ["published", "Publicados"], ["directory", "En directorio"], ["pending", "Pendientes"], ["suspended", "Suspendidos"], ["archived", "Archivados"]] as const;

export default async function Page({ searchParams }: { searchParams: Promise<{ filtro?: string; q?: string }> }) {
  const { filtro, q } = await searchParams;
  const { db, email } = await requirePlatformPage("/admin/establecimientos");
  const { data, error } = await db.rpc("platform_venues_list", { input: { filter: filtro ?? "", q: q ?? "" } });
  if (error) throw new Error(error.message);
  const items = (data as unknown as { items: VenueRow[] }).items;
  const rows: Row[] = items.map((v) => ({
    id: v.id, name: v.name, path: `/v/${v.slug}`, organization: v.organization ?? "Sin empresa", org_href: v.organization_id ? `/admin/empresas/${v.organization_id}` : null,
    status: v.suspended ? "suspended" : v.publication_status, directory: v.directory_visible ? "Sí" : "No",
    reception: v.open_state === "open" && !v.paused ? "Recibe pedidos" : v.paused ? "En pausa" : "Cerrado",
    orders: "Ver pedidos", orders_href: `/admin/pedidos?local=${v.id}`, href: `/admin/establecimientos/${v.id}`,
  }));
  return (
    <PlatformShell active="establecimientos" email={email}>
      <div className={styles.head}>
        <h1>Establecimientos</h1>
        <Link className="btn" href="/admin/nuevo-establecimiento">Nuevo establecimiento</Link>
      </div>
      <nav className="chips" aria-label="Filtros">
        {FILTERS.map(([value, label]) => <Link key={value} className="chip" href={value ? `/admin/establecimientos?filtro=${value}` : "/admin/establecimientos"} aria-current={(filtro ?? "") === value}>{label}</Link>)}
      </nav>
      <form className={styles.filters} method="get" role="search">
        {filtro && <input type="hidden" name="filtro" value={filtro} />}
        <label className="field"><span>Buscar</span><input name="q" defaultValue={q ?? ""} maxLength={100} /></label>
        <button className="btn secondary" type="submit">Buscar</button>
      </form>
      <DataTable id="l" columns={columns} rows={rows} exportName="establecimientos" empty="No hay establecimientos con ese filtro." />
    </PlatformShell>
  );
}
