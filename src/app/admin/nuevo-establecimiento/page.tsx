import { redirect } from "next/navigation";
import { requirePlatformPage } from "@/lib/platform/page-guard";

export const dynamic = "force-dynamic";

/** Esta pantalla se juntó en «Empresas y locales»: el enlace viejo sigue funcionando (y sigue cerrado para quien no es el operador). */
export default async function Page() {
  await requirePlatformPage("/admin/nuevo-establecimiento");
  redirect("/admin/negocios?nuevo=local");
}
