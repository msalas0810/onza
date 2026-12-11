import Link from "next/link";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { EmptyState, buttonClass } from "@/components/ui/primitives";
import { serverDb } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.generated";
import { StaffShell } from "@/components/ui/staff-shell";
import { loadStaffContext } from "@/features/team/server/staff-context";
import { KdsBoard } from "@/features/pos/components/kds-board";
import type { KdsBoard as Board } from "@/features/pos/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Cocina · Onza equipo" };

/** Pantalla de cocina o barra: cualquier nivel de caja del local (cocina incluida) la ve; la base decide con pos_level. */
export default async function Page({ params }: { params: Promise<{ venueId: string }> }) {
  const { venueId } = await params;
  const db = (await serverDb()) as SupabaseClient<Database>;
  const { data: auth } = await db.auth.getUser();
  if (!auth.user || auth.user.is_anonymous) redirect(`/equipo/acceso?next=${encodeURIComponent(`/staff/${venueId}/kds`)}`);
  const { data, error } = await db.rpc("pos_kds_board", { input: { venueId } });
  if (error)
    return (
      <div className="page narrow">
        <EmptyState title="No tenés acceso a la cocina de este local" action={<Link className={buttonClass({ variant: "secondary" })} href="/equipo/locales">Ver mis locales</Link>}>
          Si es un error, pedile a gerencia que revise tu rol.
        </EmptyState>
      </div>
    );
  const context = await loadStaffContext(venueId);
  const board = <KdsBoard initial={data as unknown as Board} />;
  if (!context.ok) return <main>{board}</main>;
  return (
    <StaffShell venue={context.venue} person={context.person} canSwitch={context.venueCount > 1} logout={false} section="kds">
      {board}
    </StaffShell>
  );
}
