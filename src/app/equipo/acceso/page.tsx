import { redirect } from "next/navigation";
import { staffHome } from "@/features/team/server/staff-home";
import { currentAccount } from "@/lib/account";
import { safeNext } from "@/lib/access-policy";
import { currentPortal } from "@/lib/portal";

export const dynamic = "force-dynamic";

/**
 * Alias de la puerta de Negocios (`/panel/acceso`): conserva los enlaces y marcadores anteriores. Con sesión del equipo va directo
 * a su espacio; una cuenta de cliente elige en `/sesion-activa`; sin sesión se lleva a la puerta única (o a la del operador en el
 * portal Admin, que sirve esta ruta por herencia).
 */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; vencida?: string }>;
}) {
  const { next } = await searchParams;
  const { account } = await currentAccount();
  if (account.kind === "staff") redirect(await staffHome(next));
  if (account.kind === "customer") redirect("/sesion-activa?want=equipo");
  const target = safeNext(next, "");
  if (currentPortal() === "admin") redirect("/admin/acceso");
  // Sin destino pedido, se vuelve a esta misma puerta tras entrar: así la persona cae en la barra (y no en el panel de empresa).
  redirect(`/panel/acceso?next=${encodeURIComponent(target || "/equipo/acceso")}`);
}
