import Link from "next/link";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { StaffShell } from "@/components/ui/staff-shell";
import { EmptyState, buttonClass } from "@/components/ui/primitives";
import { serverDb } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.generated";
import { loadStaffContext } from "@/features/team/server/staff-context";
import { PosTerminal } from "@/features/pos/components/pos-terminal";
import type { CatalogExtras, PosBoard } from "@/features/pos/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Caja · Onza equipo" };

/**
 * Caja del local. El acceso lo decide la base (`pos_board` → pos_level): empleado, caja, gerencia o el Mega Admin con su propia
 * cuenta. Sin sesión vuelve al acceso del equipo con este destino.
 */
export default async function Page({ params }: { params: Promise<{ venueId: string }> }) {
  const { venueId } = await params;
  const db = (await serverDb()) as SupabaseClient<Database>;
  const { data: auth } = await db.auth.getUser();
  if (!auth.user || auth.user.is_anonymous) redirect(`/equipo/acceso?next=${encodeURIComponent(`/staff/${venueId}/caja`)}`);
  const { data, error } = await db.rpc("pos_board", { input: { venueId } });
  if (error)
    return (
      <div className="page narrow">
        <EmptyState title="No tenés acceso a la caja de este local" action={<Link className={buttonClass({ variant: "secondary" })} href="/equipo/locales">Ver mis locales</Link>}>
          Si es un error, pedile a gerencia que revise tu rol.
        </EmptyState>
      </div>
    );
  const board = data as unknown as PosBoard;
  const [context, extras] = await Promise.all([loadStaffContext(venueId), db.rpc("pos_catalog_extras", { input: { venueId } })]);
  const terminal = <PosTerminal initial={board} extras={extras.error ? undefined : (extras.data as unknown as CatalogExtras)} />;
  if (!context.ok) return <main>{terminal}</main>;
  return (
    <StaffShell venue={context.venue} person={context.person} canSwitch={context.venueCount > 1} logout={false} section="caja">
      {terminal}
    </StaffShell>
  );
}
