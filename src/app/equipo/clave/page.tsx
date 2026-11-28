import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";
/** Ya no hay contraseñas de Onza: el personal entra con Google. La ruta se conserva solo para redirigir enlaces antiguos. */
export default function Page() {
  redirect("/equipo/acceso");
}
