import { requirePlatformPage } from "@/lib/platform/page-guard";
import { PlatformShell } from "@/features/platform/components/platform-shell";
import { getAdminCatalog, getEconomyOverview } from "@/features/game/server/onza-service";
import { EconomyAdmin } from "@/features/game/components/economy-admin";

export const dynamic = "force-dynamic";

/** Economía y campañas: puntos, monedas, XP, niveles y campañas. Antes vivía en /onza, fuera del panel y sin forma de volver. */
export default async function Page() {
  const { email } = await requirePlatformPage("/admin/economia");
  const [data, catalog] = await Promise.all([getEconomyOverview(), getAdminCatalog()]);
  return (
    <PlatformShell active="economia" email={email}>
      <h1 className="title-dot">Economía y campañas</h1>
      <EconomyAdmin data={data} items={catalog.map((i) => ({ id: i.id, name: i.name, sku: i.sku }))} />
    </PlatformShell>
  );
}
