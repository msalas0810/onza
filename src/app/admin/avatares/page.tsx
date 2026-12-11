import { requirePlatformPage } from "@/lib/platform/page-guard";
import { PlatformShell } from "@/features/platform/components/platform-shell";
import { getAdminCatalog, listImports } from "@/features/game/server/onza-service";
import { CatalogAdmin } from "@/features/game/components/catalog-admin";

export const dynamic = "force-dynamic";

/** Catálogo de avatares: artículos de la tienda e importación por CSV. Antes vivía en /onza/catalogo. */
export default async function Page() {
  const { email } = await requirePlatformPage("/admin/avatares");
  const [items, imports] = await Promise.all([getAdminCatalog(), listImports()]);
  return (
    <PlatformShell active="avatares" email={email}>
      <h1 className="title-dot">Catálogo de avatares</h1>
      <CatalogAdmin items={items} imports={imports} />
    </PlatformShell>
  );
}
