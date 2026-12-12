import Link from "next/link";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { EmptyState, buttonClass } from "@/components/ui/primitives";
import { serverDb } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.generated";
import { StaffShell } from "@/components/ui/staff-shell";
import { loadStaffContext } from "@/features/team/server/staff-context";
import { FloorPlan, type Floor } from "@/features/pos/components/floor-plan";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mesas · Onza equipo" };

/** Plano de mesas del local: quien atiende ve la ocupación real; caja asigna meseros y gerencia edita el plano. La base decide con pos_level. */
export default async function Page({ params }: { params: Promise<{ venueId: string }> }) {
  const { venueId } = await params;
  const db = (await serverDb()) as SupabaseClient<Database>;
  const { data: auth } = await db.auth.getUser();
  if (!auth.user || auth.user.is_anonymous) redirect(`/equipo/acceso?next=${encodeURIComponent(`/staff/${venueId}/mesas`)}`);
  const { data, error } = await db.rpc("pos_floor_get", { input: { venueId } });
  if (error)
    return (
      <div className="page narrow">
        <EmptyState title="No tenés acceso a las mesas de este local" action={<Link className={buttonClass({ variant: "secondary" })} href="/equipo/locales">Ver mis locales</Link>}>
          Si es un error, pedile a gerencia que revise tu rol.
        </EmptyState>
      </div>
    );
  const context = await loadStaffContext(venueId);
  const body = (
    <div className="page operations">
      <p><Link className={buttonClass({ variant: "quiet" })} href={`/staff/${venueId}/caja`}>← Volver a la caja</Link></p>
      <FloorPlan floor={data as unknown as Floor} caja={`/staff/${venueId}/caja`} />
    </div>
  );
  if (!context.ok) return body;
  return (
    <StaffShell venue={context.venue} person={context.person} canSwitch={context.venueCount > 1} logout={false} section="mesas">
      {body}
    </StaffShell>
  );
}
