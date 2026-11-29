"use client";

import { useState } from "react";
import { Button, Notice } from "@/components/ui/primitives";
import { DEMO_ROLES, type DemoRole } from "../roles";

const messages: Record<string, string> = {
  DEMO_NOT_CONFIGURED: "Las cuentas demo no están cargadas en este entorno.",
  CONNECTION_ERROR: "No pudimos conectar. Intentá de nuevo en un momento.",
};

/** Entra (o cambia de rol) con una cuenta demo. El servidor decide el destino: aquí no hay credenciales ni rutas. */
export async function enterDemoRole(role: DemoRole): Promise<string> {
  const response = await fetch("/api/demo-session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role }),
    cache: "no-store",
  });
  const body = (await response.json().catch(() => null)) as {
    error?: string;
    next?: string;
  } | null;
  if (!response.ok)
    throw new Error(messages[body?.error ?? ""] ?? "No pudimos abrir esa cuenta demo.");
  return body?.next ?? "/";
}

/** Los cuatro roles del entorno demo, con un clic cada uno. Solo se renderiza donde el servidor permite el acceso demo. */
export function DemoLogin({ title = "Probar con un clic" }: { title?: string }) {
  const [busy, setBusy] = useState<DemoRole | null>(null);
  const [error, setError] = useState("");

  async function enter(role: DemoRole) {
    setBusy(role);
    setError("");
    try {
      // Navegación completa: la sesión nueva se lee desde cero (carrito, cabecera, permisos).
      window.location.assign(await enterDemoRole(role));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos abrir esa cuenta demo.");
      setBusy(null);
    }
  }

  return (
    <section aria-label={title} className="stack tight">
      <p>{title}</p>
      {DEMO_ROLES.map(({ role, label, hint }) => (
        <Button
          key={role}
          type="button"
          variant="secondary"
          block
          loading={busy === role}
          disabled={busy !== null}
          onClick={() => enter(role)}
        >
          {label} <span className="muted t-label">· {hint}</span>
        </Button>
      ))}
      {error && (
        <Notice tone="warning" title="No se pudo entrar">
          {error}
        </Notice>
      )}
    </section>
  );
}
