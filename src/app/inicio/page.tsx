import { redirect } from "next/navigation";
import { currentAccount } from "@/lib/account";
import { safeNext } from "@/lib/access-policy";
import { serverDb } from "@/lib/supabase/server";
import { staffHome } from "@/features/team/server/staff-home";

export const dynamic = "force-dynamic";

/**
 * Después de entrar, cada persona va a su espacio: operador → Mega admin, empresa → Panel, equipo → su barra o local,
 * cliente → lo que pidió (o Explorar). La base decide quién es quién; esta página solo elige el destino.
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const { account } = await currentAccount();
  if (account.kind === "none" || account.kind === "guest") redirect("/acceso");
  const db = await serverDb();
  const operator = await db.rpc("platform_access", { sensitive: false });
  if (!operator.error) redirect("/admin");
  const orgs = await db.rpc("org_my");
  const hasOrg = !orgs.error && Array.isArray(orgs.data) && orgs.data.length > 0;
  if (account.kind === "staff") {
    const home = await staffHome(next);
    // Una persona de empresa sin destino de barra concreto entra a su panel.
    redirect(hasOrg && home === "/equipo/locales" ? "/panel" : home);
  }
  if (hasOrg) redirect("/panel");
  const destination = safeNext(next, "/");
  redirect(account.onboarded ? destination : `/onboarding?next=${encodeURIComponent(destination)}`);
}
