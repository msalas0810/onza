"use client";
import { useRouter } from "next/navigation";
import { GoogleSignIn } from "@/components/ui/google-sign-in";
import { portalHref } from "@/lib/portal-links";
import Link from "next/link";

/**
 * Acceso del personal de un local: SOLO con Google, con el correo que el establecimiento autorizó (membresía o invitación).
 * No hay contraseñas ni cambio de contraseña. La página del servidor decide a dónde va cada persona al volver.
 */
export function StaffLogin({ next, googleClientId }: { next?: string; googleClientId: string | null }) {
  const router = useRouter();
  const target = next ? `/equipo/acceso?next=${encodeURIComponent(next)}` : "/equipo/acceso";
  return (
    <div className="stack">
      <GoogleSignIn
        clientId={googleClientId}
        scope="company"
        next={target}
        onSuccess={(to) => {
          router.replace(to);
          router.refresh();
        }}
      />
      <p className="muted center t-label" style={{ marginTop: 16 }}>
        ¿Querés pedir tragos?{" "}
        <Link href={portalHref("clientes", "/acceso")} style={{ color: "inherit" }}>
          Acceso para clientes
        </Link>
      </p>
    </div>
  );
}
