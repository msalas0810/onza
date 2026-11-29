import { safeNext } from "@/lib/access-policy";
import { googleClientId } from "@/lib/auth/google-config";
import { PortalLogin } from "@/features/platform/components/portal-login";
import { DemoLogin } from "@/features/demo/components/demo-login";
import { demoEnabled } from "@/features/demo/server/demo-accounts";

export const dynamic = "force-dynamic";
export const metadata = { title: "Acceso de negocios" };

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
/** Destinos permitidos tras entrar: el panel de empresa, o la barra o administración de un local concreto. */
const DESTINATION = new RegExp(`^/(panel(/|$)|(staff|admin)/${UUID}(/qr)?$)`);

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
      extra={demoEnabled() ? <DemoLogin /> : undefined}
    />
  );
}
