import { requirePlatformPage } from "@/lib/platform/page-guard";
import { PlatformShell } from "@/features/platform/components/platform-shell";
import { NewOrganizationWizard } from "@/features/platform/components/new-organization-wizard";

export const dynamic = "force-dynamic";

export default async function Page() {
  const { email } = await requirePlatformPage("/admin/nueva-empresa");
  return (
    <PlatformShell active="negocios" email={email}>
      <h1 className="title-dot">Nueva empresa</h1>
      <NewOrganizationWizard />
    </PlatformShell>
  );
}
