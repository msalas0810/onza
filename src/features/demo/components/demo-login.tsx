"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Briefcase, GlassWater, ShieldCheck, User } from "lucide-react";
import { Notice } from "@/components/ui/primitives";

export type DemoRoleOption = "customer" | "bartender" | "owner" | "operator";

const ROLE: Record<DemoRoleOption, { label: string; Icon: typeof User }> = {
  customer: { label: "Cliente", Icon: User },
  bartender: { label: "Barra", Icon: GlassWater },
  owner: { label: "Dueño", Icon: Briefcase },
  operator: { label: "Mega admin", Icon: ShieldCheck },
};

const messages: Record<string, string> = {
  DEMO_NOT_CONFIGURED: "Esa cuenta demo no está cargada en este entorno.",
  CONNECTION_ERROR: "No pudimos conectar. Intentá de nuevo en un momento.",
};

/** «Probar como»: entra con una cuenta demo en un toque. Solo llama a la ruta del servidor; no conoce credenciales. */
export function DemoLogin({ roles, next = "/inicio" }: { roles: DemoRoleOption[]; next?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<DemoRoleOption | null>(null);
  const [error, setError] = useState("");
  if (roles.length === 0) return null;

  async function enter(role: DemoRoleOption) {
    setBusy(role);
    setError("");
    try {
      const response = await fetch("/api/demo-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
        cache: "no-store",
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(messages[body?.error ?? ""] ?? "No pudimos abrir esa cuenta demo.");
      }
      router.replace(role === "customer" ? next : "/inicio");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos abrir esa cuenta demo.");
      setBusy(null);
    }
  }

  return (
    <section aria-label="Probar como" className="demo-login">
      <p className="demo-login-title">Probar como</p>
      <div className="demo-login-row">
        {roles.map((role) => {
          const { label, Icon } = ROLE[role];
          return (
            <button
              key={role}
              type="button"
              className="demo-chip"
              aria-busy={busy === role}
              disabled={busy !== null}
              onClick={() => enter(role)}
            >
              <Icon size={20} aria-hidden="true" className={busy === role ? "ico-spin" : undefined} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
      {error && (
        <Notice tone="warning" title="No se pudo entrar">
          {error}
        </Notice>
      )}
    </section>
  );
}
