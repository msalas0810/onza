import { safeNext } from "@/lib/access-policy";
import { googleClientId } from "@/lib/auth/google-config";
import { PortalLogin } from "@/features/platform/components/portal-login";
import { StaffPasswordLogin } from "@/features/team/components/staff-password-login";
import { serverDb } from "@/lib/supabase/server";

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
  const destination = DESTINATION.test(target) ? target : "/panel";
  const bar = destination === "/equipo/acceso" || destination.startsWith("/staff/");
  const passwords = await staffPasswordLoginEnabled();
  return (
    <PortalLogin
      mode="company"
      next={destination}
      googleClientId={googleClientId()}
      title={bar ? "Acceso del equipo" : undefined}
      intro={
        bar
          ? "Entrá con la cuenta que te autorizó el local. Si tenés una sola barra, se abre directo."
          : passwords
            ? "Entrá con el correo de Google que autorizó tu empresa, o con tu correo y contraseña."
            : undefined
      }
      extra={passwords ? <StaffPasswordLogin next={destination} /> : undefined}
    />
  );
}

/** La base decide si el equipo puede entrar con contraseña (solo con el modo demo encendido). Ante un error, solo Google. */
async function staffPasswordLoginEnabled() {
  try {
    const { data } = await (await serverDb()).rpc("staff_password_login_enabled");
    return data === true;
  } catch {
    return false;
  }
}
