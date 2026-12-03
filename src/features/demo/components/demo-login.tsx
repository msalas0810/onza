"use client";

import { useState } from "react";
import { Button, Notice } from "@/components/ui/primitives";
import { DEMO_ROLES, type DemoRole } from "../roles";

const messages: Record<string, string> = {
  DEMO_NOT_CONFIGURED: "Las cuentas demo no están cargadas en este entorno.",
  CONNECTION_ERROR: "No pudimos conectar. Intentá de nuevo en un momento.",
  TESTER_ACCESS_NOT_CONFIGURED: "El acceso de testers no está configurado en este entorno.",
  TESTER_CODE_REQUIRED: "Escribí tu código de tester para entrar.",
  TESTER_CODE_INVALID: "Ese código de tester no es válido.",
};

/** Error con el código del servidor, para que la interfaz sepa cuándo pedir el código de tester. */
export class DemoEntryError extends Error {
  constructor(message: string, readonly code: string) {
    super(message);
  }
}

/** Entra (o cambia de rol) con una cuenta demo. El servidor decide el destino: aquí no hay credenciales ni rutas. */
export async function enterDemoRole(role: DemoRole, code?: string): Promise<string> {
  const response = await fetch("/api/demo-session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role, ...(code ? { code } : {}) }),
    cache: "no-store",
  });
  const body = (await response.json().catch(() => null)) as {
    error?: string;
    next?: string;
  } | null;
  if (!response.ok)
    throw new DemoEntryError(messages[body?.error ?? ""] ?? "No pudimos abrir esa cuenta demo.", body?.error ?? "");
  return body?.next ?? "/";
}

/** Los cuatro roles del entorno demo, con un clic cada uno. Solo se renderiza donde el servidor permite el acceso demo. */
export function DemoLogin({ title = "Probar con un clic", roles }: { title?: string; roles?: DemoRole[] }) {
  const [busy, setBusy] = useState<DemoRole | null>(null);
  const [error, setError] = useState("");
  const [needsCode, setNeedsCode] = useState(false);
  const [code, setCode] = useState("");

  async function enter(role: DemoRole) {
    setBusy(role);
    setError("");
    try {
      // Navegación completa: la sesión nueva se lee desde cero (carrito, cabecera, permisos).
      window.location.assign(await enterDemoRole(role, code.trim() || undefined));
    } catch (e) {
      if (e instanceof DemoEntryError && e.code.startsWith("TESTER_CODE")) setNeedsCode(true);
      setError(e instanceof Error ? e.message : "No pudimos abrir esa cuenta demo.");
      setBusy(null);
    }
  }

  return (
    <section aria-label={title} className="stack tight">
      <p>{title}</p>
      {needsCode && (
        <label className="stack tight">
          <span className="t-label">Código de tester</span>
          <input
            type="password"
            autoComplete="off"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            maxLength={200}
            style={{ minHeight: 44 }}
          />
        </label>
      )}
      {DEMO_ROLES.filter(({ role }) => !roles || roles.includes(role)).map(({ role, label, hint }) => (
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
