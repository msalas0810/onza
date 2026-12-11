import { requirePlatformPage } from "@/lib/platform/page-guard";
import { PlatformShell } from "@/features/platform/components/platform-shell";
import { getStoryReports } from "@/features/game/server/onza-service";
import { ModerationAdmin } from "@/features/game/components/moderation-admin";

export const dynamic = "force-dynamic";

/** Moderación de historias: reportes pendientes, ocultar y restaurar. Antes vivía en /onza/moderacion. */
export default async function Page() {
  const { email } = await requirePlatformPage("/admin/moderacion");
  const reports = await getStoryReports();
  return (
    <PlatformShell active="moderacion" email={email}>
      <h1 className="title-dot">Moderación de historias</h1>
      <ModerationAdmin reports={reports} />
    </PlatformShell>
  );
}
