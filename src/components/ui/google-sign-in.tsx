"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Notice } from "@/components/ui/primitives";

/**
 * «Continuar con Google» (Google Identity Services). El navegador solo obtiene un ID token firmado por Google; el servidor
 * (/api/auth/google) lo verifica, aplica la política del portal y crea la sesión. Nada de esto concede acceso por sí mismo.
 */
export type GoogleScope = "operator" | "company" | "customer";

type GsiId = {
  initialize(config: Record<string, unknown>): void;
  renderButton(element: HTMLElement, options: Record<string, unknown>): void;
};
declare global {
  interface Window {
    google?: { accounts: { id: GsiId } };
  }
}

const SCRIPT = "https://accounts.google.com/gsi/client";
let loading: Promise<void> | null = null;
function loadGsi(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = null;
      reject(new Error("GSI_LOAD"));
    };
    document.head.appendChild(script);
  });
  return loading;
}

const MESSAGES: Record<GoogleScope, string> = {
  operator: "Esta cuenta de Google no tiene acceso a la administración de la plataforma.",
  company: "Esta cuenta de Google no está autorizada por ningún establecimiento. Pida a quien administra su negocio que le envíe una invitación a este correo.",
  customer: "No pudimos iniciar sesión con esta cuenta de Google.",
};

export function GoogleSignIn({
  clientId,
  scope,
  next,
  onSuccess,
  hideWhenUnavailable = false,
}: {
  /** Sin configuración de Google no se dibuja nada (la pantalla ofrece otra entrada, p. ej. invitado), en vez de un aviso. */
  hideWhenUnavailable?: boolean;
  clientId: string | null;
  scope: GoogleScope;
  next: string;
  onSuccess: (redirect: string) => void | Promise<void>;
}) {
  const slot = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const attempt = useRef<() => void>(() => undefined);

  const prepare = useCallback(async () => {
    if (!clientId || !slot.current) return;
    try {
      // El nonce es de un solo uso: cada intento (también tras un fallo) pide uno nuevo.
      const res = await fetch("/api/auth/google/nonce", { cache: "no-store" });
      const { nonce } = (await res.json()) as { nonce: string };
      await loadGsi();
      const gsi = window.google!.accounts.id;
      gsi.initialize({
        client_id: clientId,
        nonce,
        ux_mode: "popup",
        auto_select: false,
        itp_support: true,
        callback: async ({ credential }: { credential?: string }) => {
          setBusy(true);
          setError("");
          try {
            const response = await fetch("/api/auth/google", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ credential, scope, next }),
            });
            const body = (await response.json().catch(() => null)) as { redirect?: string } | null;
            if (response.ok && body?.redirect) return await onSuccess(body.redirect);
            setError(
              response.status === 403 ? MESSAGES[scope]
              : response.status === 401 ? "No pudimos verificar su cuenta de Google. Intente de nuevo."
              : response.status === 503 ? "Por ahora no podés entrar con Google. Intentá de nuevo más tarde."
              : "No pudimos iniciar sesión. Intente de nuevo en unos minutos.",
            );
          } catch {
            setError("No pudimos iniciar sesión. Revise su conexión e intente de nuevo.");
          } finally {
            setBusy(false);
            attempt.current();
          }
        },
      });
      slot.current.replaceChildren();
      gsi.renderButton(slot.current, { type: "standard", theme: "outline", size: "large", text: "continue_with", shape: "pill", logo_alignment: "left", locale: "es", width: 300 });
    } catch {
      setError("No pudimos cargar el acceso con Google. Revise su conexión e intente de nuevo.");
    }
  }, [clientId, scope, next, onSuccess]);

  useEffect(() => {
    attempt.current = () => void prepare();
    attempt.current();
  }, [prepare]);

  if (!clientId && hideWhenUnavailable) return null;
  if (!clientId)
    return <Notice tone="warning" title="Acceso con Google no disponible">Por ahora no podés entrar con Google. Intentá de nuevo más tarde.</Notice>;

  return (
    <div>
      <div ref={slot} style={{ display: "flex", justifyContent: "center", minHeight: 44, colorScheme: "light", borderRadius: 999, overflow: "hidden", opacity: busy ? 0.5 : 1, pointerEvents: busy ? "none" : "auto" }} aria-busy={busy} />
      {error && (
        <div aria-live="polite" style={{ marginTop: 12 }}>
          <Notice tone="danger" title="No pudimos iniciar sesión">{error}</Notice>
        </div>
      )}
    </div>
  );
}
