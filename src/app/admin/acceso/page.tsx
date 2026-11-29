import { safeNext } from "@/lib/access-policy";
import { googleClientId } from "@/lib/auth/google-config";
import { PortalLogin } from "@/features/platform/components/portal-login";
import { DemoLogin } from "@/features/demo/components/demo-login";
import { demoEnabled } from "@/features/demo/server/demo-accounts";

export const dynamic = "force-dynamic";
export const metadata = { title: "Acceso de plataforma" };

/** Única página visible del panel sin ser operador: solo un formulario, sin pistas sobre quién puede entrar. */
export default async function Page({ searchParams }: { searchParams: Promise<{ motivo?: string; next?: string }> }) {
  const { motivo, next } = await searchParams;
  const target = safeNext(next, "/admin");
  return (
    <PortalLogin
      mode="operator"
      notice={motivo === "sesion" ? "Su sesión terminó. Inicie sesión de nuevo." : undefined}
      next={target.startsWith("/admin") ? target : "/admin"}
      googleClientId={googleClientId()}
      extra={demoEnabled() ? <DemoLogin /> : undefined}
    />
  );
}
