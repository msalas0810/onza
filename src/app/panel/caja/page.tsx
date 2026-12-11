import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/ui/primitives";
import { staffHome } from "@/features/team/server/staff-home";
import { loadPanel } from "@/lib/platform/panel-session";
import { PanelShell } from "@/features/platform/components/panel-shell";
import { PosAdmin, type AuditRow, type SalesReport, type SessionRow } from "@/features/pos/components/pos-admin";
import { StaffOpsPanel, type LossSignals, type Timesheet } from "@/features/pos/components/staff-ops-panel";
import { ReconciliationPanel, type Reconciliation } from "@/features/pos/components/reconciliation-panel";
import { PosCatalogAdmin } from "@/features/pos/components/pos-catalog-admin";
import type { CatalogExtras, PosBoard } from "@/features/pos/types";

export const dynamic = "force-dynamic";
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export default async function Page({ searchParams }: { searchParams: Promise<{ empresa?: string; local?: string; desde?: string; hasta?: string }> }) {
  const sp = await searchParams;
  const { db, orgs, org, venue } = await loadPanel("/panel/caja", sp);
  if (!org) redirect(await staffHome(undefined, "admin"));
  if (!venue)
    return <PanelShell active="caja" orgs={orgs} org={org}><h1>Caja y turnos</h1><p>Elija un local en la barra lateral para ver su caja.</p></PanelShell>;
  const boardRes = await db.rpc("pos_board", { input: { venueId: venue.id } });
  if (boardRes.error)
    return <PanelShell active="caja" orgs={orgs} org={org} venueId={venue.id}><h1>Caja y turnos · {venue.name}</h1><p>Su rol no tiene acceso a la caja de este local.</p></PanelShell>;
  const board = boardRes.data as unknown as PosBoard;
  const from = DAY.test(sp.desde ?? "") ? sp.desde! : board.businessDate;
  const to = DAY.test(sp.hasta ?? "") ? sp.hasta! : from;
  const canManage = board.level >= 4;
  const [sessions, report, audit, extras, recon, sheet, signals] = await Promise.all([
    board.level >= 3 ? db.rpc("pos_sessions_list", { input: { venueId: venue.id } }) : Promise.resolve({ data: [], error: null }),
    db.rpc("pos_sales_report", { input: { venueId: venue.id, from, to } }),
    canManage ? db.rpc("pos_audit_list", { input: { venueId: venue.id } }) : Promise.resolve({ data: [], error: null }),
    db.rpc("pos_catalog_extras", { input: { venueId: venue.id } }),
    db.rpc("pos_reconciliation", { input: { venueId: venue.id, to } }),
    db.rpc("pos_timesheet", { input: { venueId: venue.id, from, to } }),
    db.rpc("pos_loss_signals", { input: { venueId: venue.id, from, to } }),
  ]);
  return (
    <PanelShell active="caja" orgs={orgs} org={org} venueId={venue.id}>
      <h1>Caja y turnos · {venue.name}</h1>
      <p className="row wrap"><ButtonLink href={`/staff/${venue.id}/caja`}>Abrir la caja</ButtonLink> <ButtonLink variant="secondary" href={`/staff/${venue.id}/kds`}>Pantalla de cocina</ButtonLink></p>
      <form className="row wrap" method="get" aria-label="Período del informe">
        <input type="hidden" name="empresa" value={org.organization_id} />
        <input type="hidden" name="local" value={venue.id} />
        <label className="field"><span>Desde (jornada)</span><input type="date" name="desde" defaultValue={from} /></label>
        <label className="field"><span>Hasta</span><input type="date" name="hasta" defaultValue={to} /></label>
        <button className="btn secondary" type="submit">Ver</button>
      </form>
      <PosAdmin board={board} sessions={(sessions.data ?? []) as unknown as SessionRow[]} report={report.error ? null : (report.data as unknown as SalesReport)} audit={(audit.data ?? []) as unknown as AuditRow[]} canManage={canManage} />
      {(!sheet.error || !signals.error) && <StaffOpsPanel sheet={sheet.error ? null : (sheet.data as unknown as Timesheet)} signals={signals.error ? null : (signals.data as unknown as LossSignals)} canManage={canManage} />}
      {!recon.error && <ReconciliationPanel venueId={venue.id} data={recon.data as unknown as Reconciliation} canManage={canManage} />}
      {!extras.error && <PosCatalogAdmin board={board} extras={extras.data as unknown as CatalogExtras} canManage={canManage} />}
    </PanelShell>
  );
}
