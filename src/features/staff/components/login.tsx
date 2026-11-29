"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { GoogleSignIn } from "@/components/ui/google-sign-in";
import { PasswordSignIn } from "@/features/account/components/password-sign-in";
import { Notice } from "@/components/ui/primitives";
import { portalHref } from "@/lib/portal-links";

/**
 * Acceso del personal de un local: con Google (correo autorizado por el local) y, si la demo lo permite, con contraseña.
 * La autorización la decide la base; al entrar, /inicio lleva a cada persona a su espacio.
 */
export function StaffLogin({ next, googleClientId, passwordEnabled = false }: { next?: string; googleClientId: string | null; passwordEnabled?: boolean }) {
  const router = useRouter();
  const target = next ? `/inicio?next=${encodeURIComponent(next)}` : "/inicio";
  const go = (to: string) => {
    router.replace(to);
    router.refresh();
  };
  return (
    <div className="stack">
      {passwordEnabled && <PasswordSignIn onSuccess={() => go(target)} />}
      <GoogleSignIn clientId={googleClientId} scope="company" next={target} onSuccess={go} />
      {!passwordEnabled && !googleClientId && (
        <Notice tone="warning" title="Acceso no disponible">Este entorno no tiene un método de acceso configurado.</Notice>
      )}
      <p className="muted center t-label">
        <Link href={portalHref("clientes", "/acceso")}>Quiero pedir tragos</Link>
      </p>
    </div>
  );
}
