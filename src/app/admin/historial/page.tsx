import Link from "next/link";
import { requirePlatformPage } from "@/lib/platform/page-guard";
import { PlatformShell } from "@/features/platform/components/platform-shell";
import { DataTable, type Column, type Row } from "@/features/platform/components/data-table";
import { DraftsList } from "@/features/platform/components/history-panels";
import { OP_LABELS, type DraftRow, type TrashRow, type VersionRow } from "@/features/platform/admin-types";
import styles from "@/features/platform/components/platform.module.css";

export const dynamic = "force-dynamic";
type Search = { tab?: string; entidad?: string; id?: string; q?: string; antes?: string };
const TABS = [["cambios", "Línea de tiempo"], ["papelera", "Papelera"], ["borradores", "Borradores"]] as const;

const changeColumns: Column[] = [
  { key: "at", label: "Fecha", type: "date" },
  { key: "label", label: "Tipo", filter: true },
  { key: "title", label: "Registro", hrefKey: "href" },
  { key: "op", label: "Acción", type: "badge", labels: OP_LABELS, tones: { delete: "bad", insert: "ok" }, filter: true },
  { key: "fields", label: "Campos" },
  { key: "actor", label: "Quién", filter: true },
  { key: "reason", label: "Motivo" },
];
const trashColumns: Column[] = [
  { key: "at", label: "Eliminado", type: "date" },
  { key: "label", label: "Tipo", filter: true },
  { key: "title", label: "Registro", hrefKey: "href" },
  { key: "actor", label: "Quién" },
  { key: "restorable", label: "Recuperable aquí" },
];

/** Historial y recuperación: cada cambio de configuración, la papelera y los borradores del operador. */
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const tab = TABS.find(([t]) => t === sp.tab)?.[0] ?? "cambios";
  const { db, email } = await requirePlatformPage("/admin/historial");
  const base = (t: string) => `/admin/historial?tab=${t}`;
  let body: React.ReactNode;

  if (tab === "cambios") {
    const before = sp.antes && /^\d{1,18}$/.test(sp.antes) ? sp.antes : "";
    const { data, error } = await db.rpc("platform_versions_list", { input: { entity: sp.entidad ?? "", entityId: sp.id ?? "", q: (sp.q ?? "").slice(0, 100), before, limit: 300 } });
    if (error) throw new Error(error.message);
    const list = data as unknown as { items: VersionRow[]; entities: { entity: string; label: string }[] };
    const rows: Row[] = list.items.map((v) => ({
      id: v.id, at: v.at, label: v.label, title: v.title, op: v.op, href: `/admin/historial/${v.id}`,
      fields: v.op === "update" ? v.changed.join(", ") : "—", actor: v.actor_email ?? "Sistema", reason: v.reason ?? (v.restored_from ? `Restauración de #${v.restored_from}` : null),
    }));
    const oldest = list.items.at(-1)?.id;
    body = (
      <>
        <form className={styles.filters} method="get" role="search">
          <input type="hidden" name="tab" value="cambios" />
          <label className="field"><span>Tipo de registro</span>
            <select name="entidad" defaultValue={sp.entidad ?? ""}>
              <option value="">Todos</option>
              {list.entities.map((e) => <option key={e.entity} value={e.entity}>{e.label}</option>)}
            </select>
          </label>
          <label className="field"><span>Buscar (registro, persona o motivo)</span><input name="q" defaultValue={sp.q ?? ""} maxLength={100} /></label>
          {sp.id && <input type="hidden" name="id" value={sp.id} />}
          <button className="btn secondary" type="submit">Filtrar</button>
          {(sp.id || sp.entidad || sp.q) && <Link className="btn quiet" href={base("cambios")}>Ver todo</Link>}
        </form>
        {sp.id && <p className={styles.muted}>Mostrando solo el historial de un registro.</p>}
        <DataTable id="h" columns={changeColumns} rows={rows} exportName="historial" empty="Todavía no hay cambios registrados con esos filtros." />
        {oldest && list.items.length === 300 && (
          <p><Link className="btn secondary sm" href={`${base("cambios")}&antes=${oldest}${sp.entidad ? `&entidad=${sp.entidad}` : ""}${sp.id ? `&id=${sp.id}` : ""}`}>Ver cambios anteriores</Link></p>
        )}
      </>
    );
  } else if (tab === "papelera") {
    const { data, error } = await db.rpc("platform_trash_list", { input: { q: (sp.q ?? "").slice(0, 100) } });
    if (error) throw new Error(error.message);
    const items = (data as unknown as { items: TrashRow[] }).items;
    const rows: Row[] = items.map((t) => ({ id: t.id, at: t.at, label: t.label, title: t.title, href: `/admin/historial/${t.id}`, actor: t.actor_email ?? "Sistema", restorable: t.restorable ? "Sí" : "Desde su módulo" }));
    body = (
      <>
        <p className={styles.muted}>Todo lo eliminado de empresas, locales, categorías y productos queda aquí con su contenido completo. Abra un registro para recuperarlo. La papelera no se vacía: el historial es de solo inserción.</p>
        <DataTable id="t" columns={trashColumns} rows={rows} exportName="papelera" empty="La papelera está vacía." />
      </>
    );
  } else {
    const { data, error } = await db.rpc("platform_draft_list");
    if (error) throw new Error(error.message);
    body = <DraftsList drafts={data as unknown as DraftRow[]} />;
  }

  return (
    <PlatformShell active="historial" email={email} trail={[{ label: TABS.find(([t]) => t === tab)![1] }]}>
      <h1>Historial y papelera</h1>
      <nav className={styles.tabs} aria-label="Secciones del historial">
        {TABS.map(([t, label]) => <Link key={t} href={base(t)} aria-current={t === tab ? "page" : undefined}>{label}</Link>)}
      </nav>
      {body}
    </PlatformShell>
  );
}
