import { safeNext } from "@/lib/access-policy";
import { googleClientId } from "@/lib/auth/google-config";
import { PortalLogin } from "@/features/platform/components/portal-login";

export const dynamic = "force-dynamic";
export const metadata = { title: "Acceso de negocios" };

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
/** Destinos permitidos tras entrar: el panel de empresa, la puerta de la barra (`/equipo/acceso`), o la barra o administración de un local concreto. */
const DESTINATION = new RegExp(`^/(panel(/|$)|equipo/acceso$|(staff|admin)/${UUID}(/qr)?$)`);

/**
 * Única puerta de Negocios (empresas, administradores y empleados de local): solo Google, con el correo que el negocio autorizó.
 * `/equipo/acceso` es un alias de esta página. Quién ve qué lo decide el servidor después de entrar (`/panel`).
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const target = safeNext(next, "/panel");
  return (
    <PortalLogin
      mode="company"
      next={DESTINATION.test(target) ? target : "/panel"}
      googleClientId={googleClientId()}
    />
  );
}
