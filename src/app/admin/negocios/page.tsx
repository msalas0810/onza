import { requirePlatformPage } from "@/lib/platform/page-guard";
import { PlatformShell } from "@/features/platform/components/platform-shell";
import { NegociosHub, type OrgItem, type VenueItem } from "@/features/platform/components/negocios-hub";
import type { TrashRow } from "@/features/platform/admin-types";

export const dynamic = "force-dynamic";
const TABS = ["locales", "empresas", "papelera"] as const;

/** Empresas y locales: lista, alta, duplicado, administración y papelera en una sola pantalla (antes eran seis pantallas sueltas). */
export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string; nuevo?: string }> }) {
  const sp = await searchParams;
  const tab = TABS.find((t) => t === sp.tab) ?? "locales";
  const { db, email } = await requirePlatformPage("/admin/negocios");
  const [venues, orgs, trash] = await Promise.all([
    db.rpc("platform_venues_list", { input: { limit: 200 } }),
    db.rpc("platform_orgs_list", { input: { limit: 200 } }),
    db.rpc("platform_trash_list", { input: {} }),
  ]);
  for (const r of [venues, orgs, trash]) if (r.error) throw new Error(r.error.message);
  const allVenues = (venues.data as unknown as { items: (VenueItem & { publication_status: string })[] }).items;
  const allOrgs = (orgs.data as unknown as { items: OrgItem[] }).items;
  const deleted = (trash.data as unknown as { items: TrashRow[] }).items;
  const activeVenues = allVenues.filter((v) => v.publication_status !== "archived");
  const archivedVenues = allVenues.filter((v) => v.publication_status === "archived");
  const activeOrgs = allOrgs.filter((o) => o.status !== "closed");
  const closedOrgs = allOrgs.filter((o) => o.status === "closed");
  return (
    <PlatformShell active="negocios" email={email} trail={tab === "locales" ? [] : [{ label: tab === "empresas" ? "Empresas" : "Papelera" }]}>
      <NegociosHub
        tab={tab}
        venues={activeVenues}
        orgs={activeOrgs}
        trashVenues={archivedVenues.map((v) => ({ id: v.id, name: v.name, slug: v.slug, organization: v.organization }))}
        trashOrgs={closedOrgs.map((o) => ({ id: o.id, name: o.name, slug: o.slug, venues: o.venues }))}
        deleted={deleted}
        orgOptions={allOrgs.filter((o) => o.status === "active").map((o) => ({ id: o.id, name: o.name }))}
        openNew={sp.nuevo === "local"}
      />
    </PlatformShell>
  );
}
