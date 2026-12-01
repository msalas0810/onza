import { requirePlatformPage } from "@/lib/platform/page-guard";
import { PlatformShell } from "@/features/platform/components/platform-shell";
import { OverviewView } from "@/features/platform/components/overview-view";
import type { Overview } from "@/features/platform/types";

export const dynamic = "force-dynamic";

export default async function Page() {
  const { db, email } = await requirePlatformPage("/admin");
  const [{ data, error }, venues, orgs, trash] = await Promise.all([
    db.rpc("platform_overview", { input: {} }),
    db.rpc("platform_venues_list", { input: { filter: "archived", limit: 200 } }),
    db.rpc("platform_orgs_list", { input: { status: "closed", limit: 200 } }),
    db.rpc("platform_trash_list", { input: {} }),
  ]);
  if (error) throw new Error(error.message);
  // Lo que hay en la papelera: locales archivados, empresas cerradas y eliminados definitivamente restaurables.
  const trashCount =
    ((venues.data as unknown as { items?: unknown[] } | null)?.items?.length ?? 0) +
    ((orgs.data as unknown as { items?: unknown[] } | null)?.items?.length ?? 0) +
    ((trash.data as unknown as { items?: unknown[] } | null)?.items?.length ?? 0);
  return (
    <PlatformShell active="resumen" email={email}>
      <OverviewView data={data as unknown as Overview} trashCount={trashCount} />
    </PlatformShell>
  );
}
