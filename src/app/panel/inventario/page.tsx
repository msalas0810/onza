import { redirect } from "next/navigation";
import { staffHome } from "@/features/team/server/staff-home";
import { loadPanel } from "@/lib/platform/panel-session";
import { PanelShell } from "@/features/platform/components/panel-shell";
import { VenuePicker } from "@/features/platform/components/venue-picker";
import { StockPanel, type StockMovement, type StockProduct } from "@/features/platform/components/stock-panel";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ empresa?: string; local?: string }> }) {
  const sp = await searchParams;
  const { db, orgs, org, venue } = await loadPanel("/panel/inventario", sp);
  // Personal de un local sin empresa: no hay nada que mostrar acá, va a su espacio en vez de una pantalla en blanco.
  if (!org) redirect(await staffHome(undefined, "admin"));
  if (!venue)
    return <PanelShell active="inventario" orgs={orgs} org={org}><h1>Inventario</h1><VenuePicker org={org} path="/panel/inventario" what="ver su inventario" /></PanelShell>;
  const { data, error } = await db.rpc("stock_overview", { p_venue: venue.id });
  if (error) throw new Error(error.message);
  const view = data as unknown as { products: StockProduct[]; movements: StockMovement[] };
  const canEdit = ["owner", "admin", "venue_manager", "ops_manager"].includes(org.role);
  return (
    <PanelShell active="inventario" orgs={orgs} org={org} venueId={venue.id}>
      <h1>Inventario · {venue.name}</h1>
      <StockPanel products={view.products} movements={view.movements} canEdit={canEdit} />
    </PanelShell>
  );
}
