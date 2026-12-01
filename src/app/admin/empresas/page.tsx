import Link from "next/link";
import { requirePlatformPage } from "@/lib/platform/page-guard";
import { PlatformShell } from "@/features/platform/components/platform-shell";
import { ORG_STATUS, type OrgRow } from "@/features/platform/types";
import { DataTable, type Column, type Row } from "@/features/platform/components/data-table";
import styles from "@/features/platform/components/platform.module.css";

export const dynamic = "force-dynamic";
const columns: Column[] = [
  { key: "name", label: "Empresa", hrefKey: "href", subKey: "slug" },
  { key: "country", label: "País", filter: true },
  { key: "plan", label: "Plan", filter: true },
  { key: "status", label: "Estado", type: "badge", labels: Object.fromEntries(Object.entries(ORG_STATUS).map(([k, v]) => [k, v.label])), tones: Object.fromEntries(Object.entries(ORG_STATUS).map(([k, v]) => [k, v.tone])), filter: true },
  { key: "demo", label: "Demostración", filter: true },
  { key: "venues", label: "Locales", type: "number" },
  { key: "members", label: "Personas", type: "number" },
  { key: "orders_30d", label: "Pedidos 30 d", type: "number", hrefKey: "orders_href" },
  { key: "created_at", label: "Alta", type: "date" },
];

export default async function Page({ searchParams }: { searchParams: Promise<{ estado?: string; demo?: string; q?: string }> }) {
  const { estado, demo, q } = await searchParams;
  const { db, email } = await requirePlatformPage("/admin/empresas");
  const { data, error } = await db.rpc("platform_orgs_list", { input: { status: estado ?? "", demo: demo ?? "", q: q ?? "" } });
  if (error) throw new Error(error.message);
  const list = data as unknown as { total: number; items: OrgRow[] };
  const rows: Row[] = list.items.map((o) => ({
    id: o.id, name: o.name, slug: `/${o.slug}`, country: o.country, plan: o.plan, status: o.status, demo: o.is_demo ? "Sí" : "No", venues: o.venues, members: o.members,
    orders_30d: o.orders_30d, created_at: o.created_at, href: `/admin/empresas/${o.id}`, orders_href: `/admin/pedidos?empresa=${o.id}`,
  }));
  return (
    <PlatformShell active="empresas" email={email}>
      <div className={styles.head}>
        <h1>Empresas</h1>
        <Link className="btn" href="/admin/nueva-empresa">Nueva empresa</Link>
      </div>
      <form className={styles.filters} method="get" role="search">
        <label className="field"><span>Estado</span>
          <select name="estado" defaultValue={estado ?? ""}><option value="">Todos</option><option value="active">Activas</option><option value="suspended">Suspendidas</option><option value="closed">Desactivadas</option></select>
        </label>
        <label className="field"><span>Demostración</span>
          <select name="demo" defaultValue={demo ?? ""}><option value="">Todas</option><option value="true">Solo demostración</option><option value="false">Sin demostración</option></select>
        </label>
        <label className="field"><span>Buscar</span><input name="q" defaultValue={q ?? ""} maxLength={100} /></label>
        <button className="btn secondary" type="submit">Filtrar</button>
      </form>
      <DataTable id="e" columns={columns} rows={rows} exportName="empresas" empty="No hay empresas con esos filtros." />
    </PlatformShell>
  );
}
