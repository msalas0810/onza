import { StaffShell } from "@/components/ui/staff-shell";
import { staffGate } from "@/components/ui/staff-gate";
import { getAdminMenu } from "@/features/catalog/server/queries";
import { getVenueSummaryRange } from "@/features/analytics/server/queries";
import { tonight } from "@/features/analytics/period";
import { AdminPanel } from "@/features/admin/components/admin-panel";
import { cancelReasonReady } from "@/features/staff/server/capabilities";
import { defaultAdminTab, isAdminTab, type AdminTab } from "@/features/admin/admin-tabs";
import { loadStaffContext } from "@/features/team/server/staff-context";
import { ConfigurationState } from "@/components/ui/configuration-state";
import { getVenueMap, listSpots } from "@/features/delivery/server/queries";
import { socialEnabled } from "@/lib/social-flag";

export const dynamic = "force-dynamic";
export const metadata = { title: "Administración · Onza equipo" };
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ venueId: string }>;
  searchParams: Promise<{ tab?: string; editar?: string; estado?: string }>;
}) {
  const { venueId } = await params;
  const { tab, editar, estado } = await searchParams;
  const current: AdminTab = isAdminTab(tab) ? tab : defaultAdminTab;
  const context = await loadStaffContext(venueId, true);
  const gate = staffGate(context, `/admin/${venueId}?tab=${current}`);
  if (gate || !context.ok) return gate;
  let data;
  try {
    const period = tonight();
    const [menu, summary, spots, map, reasonReachesCustomer] = await Promise.all([
      getAdminMenu(venueId),
      getVenueSummaryRange(venueId, period.from, period.to),
      // Una base sin la migración 025 no tiene lugares: el panel sigue funcionando como siempre.
      listSpots(venueId).catch(() => []),
      getVenueMap(venueId).catch(() => null),
      cancelReasonReady(),
    ]);
    data = { menu, summary, spots, map, period, reasonReachesCustomer };
  } catch (error) {
    return (
      <StaffShell venue={context.venue} person={context.person}>
        <ConfigurationState error={error} />
      </StaffShell>
    );
  }
  return (
    <StaffShell
      venue={context.venue}
      person={context.person}
      canSwitch={context.venueCount > 1}
    >
      <AdminPanel
        key={`${current}:${editar ?? ""}:${estado ?? ""}`}
        venue={context.venue}
        {...data.menu}
        summary={data.summary}
        spots={data.spots}
        map={data.map}
        period={data.period}
        tab={current}
        editId={editar}
        orderStatus={estado}
        social={socialEnabled()}
        reasonReachesCustomer={data.reasonReachesCustomer}
      />
    </StaffShell>
  );
}
