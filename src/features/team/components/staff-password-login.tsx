"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Notice, TextField } from "@/components/ui/primitives";
import { PasswordField } from "@/features/account/components/auth-form";
import { errorMessage } from "@/lib/errors";

/**
 * Correo y contraseña para el equipo, SOLO cuando la base tiene encendido el acceso de demostración (`staff_password_login`
 * con `demo_enabled`). Usa la misma ruta del servidor que los clientes (/api/auth/password: límite de intentos, mismo error
 * para correo inexistente o clave errónea). Entrar no concede nada: el servidor decide a qué barra va según sus membresías.
 */
export function StaffPasswordLogin({ next }: { next: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (!email.includes("@")) return setError("Escribí el correo que te dio el local.");
    if (password.length < 8) return setError("La contraseña tiene al menos 8 caracteres.");
    setBusy(true);
    try {
      const response = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: email.trim(), password, next }),
      });
      const body = (await response.json().catch(() => ({}))) as { redirect?: string; error?: string };
      if (response.ok && body.redirect) {
        router.replace(body.redirect);
        router.refresh();
        return;
      }
      setError(errorMessage(new Error(body.error ?? "CONNECTION_ERROR")));
    } catch {
      setError(errorMessage(new Error("CONNECTION_ERROR")));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="staff-password-login" onSubmit={submit} noValidate aria-labelledby="staff-password-title">
      <p className="staff-password-divider" id="staff-password-title">
        o con correo y contraseña
      </p>
      {error && (
        <div aria-live="polite">
          <Notice tone="danger">{error}</Notice>
        </div>
      )}
      <TextField
        label="Correo"
        type="email"
        inputMode="email"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <PasswordField label="Contraseña" autoComplete="current-password" value={password} onChange={setPassword} />
      <Button type="submit" loading={busy}>
        Entrar
      </Button>
      <p className="hint">Acceso de demostración: solo existe mientras el local no use Google.</p>
    </form>
  );
}
