import { redirect } from "next/navigation";
import { staffHome } from "@/features/team/server/staff-home";
import { loadPanel } from "@/lib/platform/panel-session";
import { PanelShell } from "@/features/platform/components/panel-shell";
import { VenuePicker } from "@/features/platform/components/venue-picker";
import { PlatformApiProvider } from "@/features/platform/components/platform-api";
import { VenueEditor } from "@/features/platform/components/venue-panels";
import type { VenueDetail } from "@/features/platform/types";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ empresa?: string; local?: string }> }) {
  const sp = await searchParams;
  const { db, orgs, org, venue } = await loadPanel("/panel/horarios", sp);
  // Personal de un local sin empresa: no hay nada que mostrar acá, va a su espacio en vez de una pantalla en blanco.
  if (!org) redirect(await staffHome(undefined, "admin"));
  if (!venue || !["owner", "admin", "venue_manager", "ops_manager"].includes(org.role))
    return <PanelShell active="horarios" orgs={orgs} org={org} venueId={venue?.id}><h1>Horarios y servicio</h1>{venue ? <p>Su rol no permite cambiar estos datos.</p> : <VenuePicker org={org} path="/panel/horarios" what="ver sus horarios" />}</PanelShell>;
  const { data, error } = await db.from("venues").select("id,name,slug,zone,hours,eta_minutes,brand_color,demo_listed,service_modes,open_state,paused,capacity,auto_accept,publication_status,suspended_at,suspended_reason").eq("id", venue.id).single();
  if (error) throw new Error(error.message);
  return (
    <PanelShell active="horarios" orgs={orgs} org={org} venueId={venue.id}>
      <h1>Horarios y servicio · {venue.name}</h1>
      <PlatformApiProvider>
        <VenueEditor mode="company" venue={data as unknown as VenueDetail["venue"]} />
      </PlatformApiProvider>
    </PanelShell>
  );
}
