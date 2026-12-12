import { ButtonLink } from "@/components/ui/primitives";
import Link from "next/link";
import QRCode from "qrcode";
import { notFound } from "next/navigation";
import { requirePlatformPage } from "@/lib/platform/page-guard";
import { PlatformShell } from "@/features/platform/components/platform-shell";
import { VenueActions, VenueEditor } from "@/features/platform/components/venue-panels";
import { VenuePeople } from "@/features/platform/components/venue-people";
import { VenuePosControl, type VenuePosSummary } from "@/features/pos/components/venue-pos-control";
import type { PosBoard } from "@/features/pos/types";
import { BackLink } from "@/features/platform/components/back-link";
import { OP_LABELS, type VersionRow } from "@/features/platform/admin-types";
import { VENUE_STATUS, formatCrc, formatDate, type MenuView, type OrgDetail, type OrgRow, type VenueDetail } from "@/features/platform/types";
import styles from "@/features/platform/components/platform.module.css";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const TABS = [["resumen", "Resumen"], ["personal", "Personal"], ["menu", "Menú"], ["caja", "Caja"], ["qr", "QR"], ["historial", "Historial"]] as const;

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const tab = TABS.find(([t]) => t === sp.tab)?.[0] ?? "resumen";
  const { db, email } = await requirePlatformPage(`/admin/establecimientos/${id}`);
  if (!UUID.test(id)) notFound();
  const [venueRes, menuRes] = await Promise.all([db.rpc("platform_venue_get", { p_id: id }), db.rpc("platform_venue_menu", { p_id: id })]);
  if (venueRes.error) {
    if (venueRes.error.message.includes("NOT_FOUND")) notFound();
    throw new Error(venueRes.error.message);
  }
  const d = venueRes.data as unknown as VenueDetail;
  const menu = (menuRes.data ?? { categories: [], products: [] }) as unknown as MenuView;
  const v = d.venue;
  // Solo se piden cuando la pestaña los usa.
  const orgs = tab === "personal" && !d.organization ? ((await db.rpc("platform_orgs_list", { input: { status: "active", limit: 200 } })).data as unknown as { items: OrgRow[] } | null)?.items ?? [] : [];
  // Invitaciones pendientes que alcanzan a este local (sin lista de locales = todos): el enlace solo se ve al crearla, así que hay que poder renovarla.
  const pending =
    tab === "personal" && d.organization
      ? (((await db.rpc("platform_org_get", { p_id: d.organization.id })).data as unknown as OrgDetail | null)?.invitations ?? []).filter(
          (i) => i.state === "pending" && (!i.venue_ids || i.venue_ids.includes(id)),
        )
      : [];
  const versions = tab === "historial" ? ((await db.rpc("platform_versions_list", { input: { entity: "public.venues", entityId: id, limit: 15 } })).data as unknown as { items: VersionRow[] } | null)?.items ?? [] : [];
  let posSummary: VenuePosSummary | null = null;
  if (tab === "caja") {
    const [board, fiscal, rules, floor] = await Promise.all([
      db.rpc("pos_board", { input: { venueId: id } }), db.rpc("fiscal_settings_get", { input: { venueId: id } }),
      db.rpc("pos_price_rules_list", { input: { venueId: id } }), db.rpc("pos_floor_get", { input: { venueId: id } }),
    ]);
    if (!board.error) {
      const b = board.data as unknown as PosBoard;
      const spots = ((floor.data ?? { spots: [] }) as unknown as { spots: { placed: boolean }[] }).spots;
      posSummary = {
        venueId: id, modules: b.modules, terminals: b.terminals.map((t) => ({ id: t.id, name: t.name, kind: t.kind, verification: t.verification })),
        fiscalMode: ((fiscal.data ?? { mode: "off" }) as unknown as { mode: "off" | "external" | "onza" }).mode,
        priceRules: ((rules.data ?? { rules: [] }) as unknown as { rules: { active: boolean; archived: boolean }[] }).rules.filter((r) => r.active && !r.archived).length,
        floorPlaced: spots.filter((x) => x.placed).length, floorTotal: spots.length,
      };
    }
  }
  const link = `${process.env.APP_ORIGIN ?? ""}${d.menu_link}`;
  const qr = tab === "qr" ? await QRCode.toDataURL(link, { width: 480, margin: 2, errorCorrectionLevel: "M" }) : "";
  const max = Math.max(1, ...d.activity_30d.map((a) => a.orders));
  return (
    <PlatformShell active="negocios" email={email} trail={[{ label: "Locales", href: "/admin/negocios" }, { label: v.name }]}>
      <BackLink href={v.publication_status === "archived" ? "/admin/negocios?tab=papelera" : "/admin/negocios"}>Volver a Empresas y locales</BackLink>
      <div className={styles.head}>
        <h1>{v.name}</h1>
        <span className={styles.badge} data-tone={v.suspended_at ? "warn" : v.publication_status === "published" ? "ok" : undefined}>
          {v.suspended_at ? "Suspendido" : (VENUE_STATUS[v.publication_status] ?? v.publication_status)}
        </span>
      </div>
      <p className={styles.muted}>{d.organization ? <>Empresa: <Link href={`/admin/empresas/${d.organization.id}`}>{d.organization.name}</Link></> : "Sin empresa asignada"} · {v.zone || "sin zona"}</p>
      {v.publication_status === "archived" && <p className={styles.muted}>Está en la papelera. Use «Restaurar» para devolverlo a la lista como borrador.</p>}
      <nav className={styles.tabs} aria-label="Secciones del local">
        {TABS.map(([k, label]) => <Link key={k} href={`/admin/establecimientos/${id}?tab=${k}`} aria-current={k === tab ? "page" : undefined}>{label}</Link>)}
      </nav>

      {tab === "resumen" && (
        <>
          {v.suspended_at && <p>Suspendido: {v.suspended_reason}</p>}
          <VenueActions venue={v} />
          <nav className={styles.actions} aria-label="Relacionado con el establecimiento">
            <ButtonLink variant="secondary" size="sm" href={`/admin/pedidos?local=${v.id}`}>Pedidos</ButtonLink>
          </nav>
          <h2>Recepción de pedidos</h2>
          <p>{v.open_state === "open" && !v.paused ? "Recibiendo pedidos" : v.paused ? "En pausa" : "Cerrado"} · capacidad {v.capacity} · aceptación automática {v.auto_accept ? "activa" : "apagada"}.</p>
          <h2>Actividad de 30 días</h2>
          <div className={styles.bars} role="img" aria-label={`Pedidos por día, máximo ${max}`}>
            {d.activity_30d.map((a) => <span key={a.day} title={`${a.day}: ${a.orders}`} style={{ height: `${Math.max(3, (a.orders / max) * 100)}%` }} />)}
          </div>
          <h2>Datos, horarios y servicio</h2>
          <VenueEditor venue={v} />
        </>
      )}
      {tab === "caja" && (posSummary ? <VenuePosControl summary={posSummary} /> : <p className={styles.muted}>No se pudo leer la caja de este local.</p>)}
      {tab === "personal" && (
        <VenuePeople venue={{ id: v.id, name: v.name, organization_id: d.organization?.id ?? null, organization: d.organization?.name ?? null }} staff={d.staff} invitations={pending} orgs={orgs.map((o) => ({ id: o.id, name: o.name }))} />
      )}
      {tab === "menu" && (
        <>
          <p className={styles.muted}>{menu.products.length} productos en {menu.categories.length} categorías · {d.spots} lugares en el plano. La edición la hace el equipo del local con su administrador.</p>
          <div className={styles.scroll}>
            <table className={styles.table}>
              <thead><tr><th>Categoría</th><th>Producto</th><th className={styles.num}>Precio</th><th>Estado</th></tr></thead>
              <tbody>
                {menu.products.length === 0 && <tr><td colSpan={4} className={styles.muted}>Sin productos.</td></tr>}
                {menu.products.slice(0, 200).map((p) => (
                  <tr key={p.id}><td>{menu.categories.find((c) => c.id === p.category_id)?.label}</td><td>{p.name}</td><td className={styles.num}>{formatCrc(p.price_minor)}</td><td>{p.archived ? "Archivado" : p.available ? "Disponible" : "Agotado"}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {tab === "qr" && (
        <>
          <p><a href={d.menu_link}>{link}</a></p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={styles.qr} src={qr} alt="Código QR del menú del establecimiento" />
          <p className={styles.muted}>Se activa cuando el establecimiento está publicado.</p>
        </>
      )}
      {tab === "historial" && (
        <>
          <p className={styles.muted}>Últimos cambios de este local. Desde el comparador se puede restaurar el registro entero o un solo campo.</p>
          <div className={styles.scroll}>
            <table className={styles.table}>
              <thead><tr><th>Fecha</th><th>Acción</th><th>Campos</th><th>Quién</th><th /></tr></thead>
              <tbody>
                {versions.length === 0 && <tr><td colSpan={5} className={styles.muted}>Todavía no hay cambios registrados.</td></tr>}
                {versions.map((x) => (
                  <tr key={x.id}><td>{formatDate(x.at)}</td><td>{OP_LABELS[x.op]}</td><td>{x.op === "update" ? x.changed.join(", ") : "—"}</td><td>{x.actor_email ?? "Sistema"}</td><td><Link href={`/admin/historial/${x.id}`}>Comparar</Link></td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p><Link href={`/admin/historial?entidad=public.venues&id=${id}`}>Ver todo el historial de este local</Link></p>
        </>
      )}
    </PlatformShell>
  );
}
