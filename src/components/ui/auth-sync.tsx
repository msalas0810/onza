"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { isConfigured } from "@/lib/supabase/config";

/**
 * Mantiene coherente la pantalla con la cuenta real del navegador. Las cookies de sesión son compartidas entre pestañas:
 * si otra pestaña cierra sesión o entra con otra cuenta, esta pestaña seguiría mostrando la cuenta anterior hasta su
 * próxima petición. `userId` es la cuenta con la que el servidor renderizó esta pantalla; si el cliente de Auth informa
 * otra (o ninguna), se pide al servidor que vuelva a decidir (el proxy redirige al acceso o a la elección de cuenta).
 * SIGNED_IN también se emite al volver a enfocar la pestaña, por eso solo se compara la identidad.
 * El cliente de Supabase (~68 KB gzip) se carga después de hidratar y en un momento ocioso: esta isla vive en el layout,
 * y con import estático ese peso bloqueaba la primera pintura interactiva de todas las pantallas.
 */
export function AuthSync({ userId }: { userId: string | null }) {
  const router = useRouter();
  useEffect(() => {
    if (!isConfigured()) return;
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    const start = () =>
      void import("@/lib/supabase/browser").then(({ browserDb }) => {
        if (cancelled) return;
        const { data } = browserDb().auth.onAuthStateChange((event, session) => {
          if (event === "INITIAL_SESSION" || event === "TOKEN_REFRESHED") return;
          if (event === "USER_UPDATED") return;
          if ((session?.user.id ?? null) !== userId) router.refresh();
        });
        unsubscribe = () => data.subscription.unsubscribe();
      });
    const idle = window.requestIdleCallback
      ? window.requestIdleCallback(start, { timeout: 2000 })
      : window.setTimeout(start, 300);
    return () => {
      cancelled = true;
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
      unsubscribe?.();
    };
  }, [userId, router]);
  return null;
}
