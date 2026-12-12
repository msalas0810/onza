import { redirect } from "next/navigation";
import { staffHome } from "@/features/team/server/staff-home";
import { loadPanel } from "@/lib/platform/panel-session";
import { PanelShell } from "@/features/platform/components/panel-shell";
import { VenuePicker } from "@/features/platform/components/venue-picker";
import { InventoryAdmin, type InvOverview } from "@/features/pos/components/inventory-admin";

export const dynamic = "force-dynamic";
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Insumos, recetas y costeo del local (migración 069). La base decide el acceso: gerencia o analista. */
export default async function Page({ searchParams }: { searchParams: Promise<{ empresa?: string; local?: string; desde?: string; hasta?: string }> }) {
  const sp = await searchParams;
  const { db, orgs, org, venue } = await loadPanel("/panel/insumos", sp);
  if (!org) redirect(await staffHome(undefined, "admin"));
  if (!venue)
    return <PanelShell active="insumos" orgs={orgs} org={org}><h1>Insumos y recetas</h1><VenuePicker org={org} path="/panel/insumos" what="ver sus insumos y recetas" /></PanelShell>;
  const range = { ...(DAY.test(sp.desde ?? "") ? { from: sp.desde } : {}), ...(DAY.test(sp.hasta ?? "") ? { to: sp.hasta } : {}) };
  const { data, error } = await db.rpc("inventory_overview", { input: { venueId: venue.id, ...range } });
  const canManage = ["owner", "admin", "venue_manager", "ops_manager"].includes(org.role);
  return (
    <PanelShell active="insumos" orgs={orgs} org={org} venueId={venue.id}>
      <h1>Insumos y recetas · {venue.name}</h1>
      {error ? <p>Su rol no tiene acceso a costos de este local.</p> : (
        <>
          <form className="row wrap" method="get" aria-label="Período">
            <input type="hidden" name="empresa" value={org.organization_id} />
            <input type="hidden" name="local" value={venue.id} />
            <label className="field"><span>Desde (jornada)</span><input type="date" name="desde" defaultValue={(data as unknown as InvOverview).from} /></label>
            <label className="field"><span>Hasta</span><input type="date" name="hasta" defaultValue={(data as unknown as InvOverview).to} /></label>
            <button className="btn secondary" type="submit">Ver</button>
          </form>
          <InventoryAdmin venueId={venue.id} view={data as unknown as InvOverview} canManage={canManage} />
        </>
      )}
    </PanelShell>
  );
}
