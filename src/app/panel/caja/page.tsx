import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { TabNav } from "@/components/ui/tab-nav";
import { ButtonLink } from "@/components/ui/primitives";
import { staffHome } from "@/features/team/server/staff-home";
import { loadPanel } from "@/lib/platform/panel-session";
import { PanelShell } from "@/features/platform/components/panel-shell";
import { VenuePicker } from "@/features/platform/components/venue-picker";
import { PosAdmin, type AuditRow, type SalesReport, type SessionRow } from "@/features/pos/components/pos-admin";
import { StaffOpsPanel, type LossSignals, type Timesheet } from "@/features/pos/components/staff-ops-panel";
import { ReconciliationPanel, type Reconciliation } from "@/features/pos/components/reconciliation-panel";
import { FloorPlan, type Floor } from "@/features/pos/components/floor-plan";
import { PriceRulesPanel, type PriceRules } from "@/features/pos/components/price-rules-panel";
import { FiscalPanel, type FiscalList, type FiscalSettings } from "@/features/pos/components/fiscal-panel";
import { PosCatalogAdmin } from "@/features/pos/components/pos-catalog-admin";
import type { CatalogExtras, PosBoard } from "@/features/pos/types";

export const dynamic = "force-dynamic";
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const VIEWS = [["hoy", "Hoy"], ["equipo", "Equipo"], ["conciliacion", "Conciliación"], ["plano", "Plano de mesas"], ["productos", "Productos de caja"], ["precios", "Precios"], ["facturacion", "Facturación"], ["ajustes", "Ajustes y terminales"], ["revisar", "Para revisar"]] as const;
type View = (typeof VIEWS)[number][0];

export default async function Page({ searchParams }: { searchParams: Promise<{ empresa?: string; local?: string; desde?: string; hasta?: string; ver?: string }> }) {
  const sp = await searchParams;
  const { db, orgs, org, venue } = await loadPanel("/panel/caja", sp);
  if (!org) redirect(await staffHome(undefined, "admin"));
  if (!venue)
    return <PanelShell active="caja" orgs={orgs} org={org}><h1>Caja y turnos</h1><VenuePicker org={org} path="/panel/caja" what="ver su caja" /></PanelShell>;
  const boardRes = await db.rpc("pos_board", { input: { venueId: venue.id } });
  if (boardRes.error)
    return <PanelShell active="caja" orgs={orgs} org={org} venueId={venue.id}><h1>Caja y turnos · {venue.name}</h1><p>Su rol no tiene acceso a la caja de este local.</p></PanelShell>;
  const board = boardRes.data as unknown as PosBoard;
  const from = DAY.test(sp.desde ?? "") ? sp.desde! : board.businessDate;
  const to = DAY.test(sp.hasta ?? "") ? sp.hasta! : from;
  const canManage = board.level >= 4;
  const visible = VIEWS.filter(([id]) => (id === "ajustes" || id === "revisar" || id === "precios" ? canManage : id === "facturacion" ? board.level >= 3 : true));
  const view: View = visible.some(([id]) => id === sp.ver) ? (sp.ver as View) : "hoy";
  const need = (...v: View[]) => v.includes(view);
  const none = Promise.resolve({ data: null, error: { message: "no solicitado" } });
  const [sessions, report, audit, extras, recon, sheet, signals, retired, floor, prices, fiscalSettings, fiscalDocs] = await Promise.all([
    need("hoy") && board.level >= 3 ? db.rpc("pos_sessions_list", { input: { venueId: venue.id } }) : Promise.resolve({ data: [], error: null }),
    need("hoy") ? db.rpc("pos_sales_report", { input: { venueId: venue.id, from, to } }) : none,
    need("revisar") && canManage ? db.rpc("pos_audit_list", { input: { venueId: venue.id } }) : Promise.resolve({ data: [], error: null }),
    need("productos") ? db.rpc("pos_catalog_extras", { input: { venueId: venue.id } }) : none,
    need("conciliacion") ? db.rpc("pos_reconciliation", { input: { venueId: venue.id, to } }) : none,
    need("equipo") ? db.rpc("pos_timesheet", { input: { venueId: venue.id, from, to } }) : none,
    need("equipo") ? db.rpc("pos_loss_signals", { input: { venueId: venue.id, from, to } }) : none,
    // Las terminales retiradas no vienen en el tablero: se leen aparte (RLS limita a quien opera el local) para poder restaurarlas.
    need("ajustes") && canManage
      ? (db as unknown as SupabaseClient).from("pos_terminals").select("id,name,kind").eq("venue_id", venue.id).eq("status", "retired").order("name")
      : Promise.resolve({ data: [], error: null }),
    need("plano") ? db.rpc("pos_floor_get", { input: { venueId: venue.id } }) : none,
    need("precios") && canManage ? db.rpc("pos_price_rules_list", { input: { venueId: venue.id } }) : none,
    need("facturacion") ? db.rpc("fiscal_settings_get", { input: { venueId: venue.id } }) : none,
    need("facturacion") ? db.rpc("fiscal_documents_list", { input: { venueId: venue.id } }) : none,
  ]);
  const base = `empresa=${org.organization_id}&local=${venue.id}`;
  const period = need("hoy", "equipo", "conciliacion");
  return (
    <PanelShell active="caja" orgs={orgs} org={org} venueId={venue.id}>
      <h1>Caja y turnos · {venue.name}</h1>
      <p className="row wrap"><ButtonLink href={`/staff/${venue.id}/caja`}>Abrir la caja</ButtonLink> <ButtonLink variant="secondary" href={`/staff/${venue.id}/kds`}>Pantalla de cocina</ButtonLink></p>
      <TabNav label="Secciones de caja" active={view} tabs={visible.map(([id, label]) => ({ id, label, href: `/panel/caja?${base}&ver=${id}${DAY.test(sp.desde ?? "") ? `&desde=${sp.desde}` : ""}${DAY.test(sp.hasta ?? "") ? `&hasta=${sp.hasta}` : ""}` }))} />
      {period && (
        <form className="row wrap" method="get" aria-label="Período del informe">
          <input type="hidden" name="empresa" value={org.organization_id} />
          <input type="hidden" name="local" value={venue.id} />
          <input type="hidden" name="ver" value={view} />
          <label className="field"><span>Desde (jornada)</span><input type="date" name="desde" defaultValue={from} /></label>
          <label className="field"><span>Hasta</span><input type="date" name="hasta" defaultValue={to} /></label>
          <button className="btn secondary" type="submit">Ver</button>
        </form>
      )}
      {need("hoy", "ajustes", "revisar") && (
        <PosAdmin view={view === "hoy" ? "hoy" : view === "ajustes" ? "ajustes" : "revisar"} board={board} sessions={(sessions.data ?? []) as unknown as SessionRow[]} report={report.error ? null : (report.data as unknown as SalesReport)} audit={(audit.data ?? []) as unknown as AuditRow[]}
          retired={(retired.data ?? []) as { id: string; name: string; kind: string }[]} canManage={canManage} />
      )}
      {need("equipo") && (!sheet.error || !signals.error) && <StaffOpsPanel sheet={sheet.error ? null : (sheet.data as unknown as Timesheet)} signals={signals.error ? null : (signals.data as unknown as LossSignals)} canManage={canManage} />}
      {need("conciliacion") && !recon.error && <ReconciliationPanel venueId={venue.id} data={recon.data as unknown as Reconciliation} canManage={canManage} />}
      {need("plano") && !floor.error && <FloorPlan floor={floor.data as unknown as Floor} caja={`/staff/${venue.id}/caja`} />}
      {need("precios") && !prices.error && <PriceRulesPanel venueId={venue.id} data={prices.data as unknown as PriceRules} catalog={board.catalog} canManage={canManage} />}
      {need("facturacion") && !fiscalSettings.error && !fiscalDocs.error && <FiscalPanel venueId={venue.id} settings={fiscalSettings.data as unknown as FiscalSettings} list={fiscalDocs.data as unknown as FiscalList} canManage={canManage} />}
      {need("productos") && !extras.error && <PosCatalogAdmin board={board} extras={extras.data as unknown as CatalogExtras} canManage={canManage} />}
    </PanelShell>
  );
}
