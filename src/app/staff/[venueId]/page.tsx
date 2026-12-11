import { StaffShell } from "@/components/ui/staff-shell";
import { staffGate } from "@/components/ui/staff-gate";
import { StaffQueue } from "@/features/staff/components/queue";
import { loadStaffContext } from "@/features/team/server/staff-context";
import { barAvailabilityReady, cancelReasonReady } from "@/features/staff/server/capabilities";

export const dynamic = "force-dynamic";
export const metadata = { title: "Barra · Onza equipo" };
export default async function Page({
  params,
}: {
  params: Promise<{ venueId: string }>;
}) {
  const { venueId } = await params;
  const context = await loadStaffContext(venueId);
  const gate = staffGate(context, `/staff/${venueId}`);
  if (gate || !context.ok) return gate;
  // Administración usa el comando de siempre; un empleado necesita la función de la barra (migración 057).
  const canMarkSoldOut = context.person.role !== "bartender" || (await barAvailabilityReady());
  const reasonReachesCustomer = await cancelReasonReady();
  return (
    <StaffShell
      venue={context.venue}
      person={context.person}
      canSwitch={context.venueCount > 1}
      logout={false}
      section="barra"
    >
      <StaffQueue
        venue={context.venue}
        role={context.person.role}
        canSwitch={context.venueCount > 1}
        canMarkSoldOut={canMarkSoldOut}
        reasonReachesCustomer={reasonReachesCustomer}
      />
    </StaffShell>
  );
}
