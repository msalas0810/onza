"use client";
import { useState } from "react";
import { browserDb } from "@/lib/supabase/browser";
import { Button, TextField } from "@/components/ui/primitives";
import { errorMessage } from "@/lib/errors";

/** Ingreso con correo y contraseña (sin alta). Lo usan el equipo, las empresas y el operador cuando la demo lo permite. */
export function PasswordSignIn({ onSuccess, submitLabel = "Entrar" }: { onSuccess: () => void | Promise<void>; submitLabel?: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const { error: e } = await browserDb().auth.signInWithPassword({ email: email.trim(), password });
      if (e) throw new Error(e.status && e.status >= 500 ? "CONNECTION_ERROR" : "BAD_CREDENTIALS");
      await onSuccess();
    } catch (e) {
      setError(e instanceof Error && e.message === "BAD_CREDENTIALS" ? "Correo o contraseña incorrectos." : errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="stack tight" onSubmit={submit} noValidate>
      <TextField label="Correo" type="email" autoComplete="username" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <TextField label="Contraseña" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      <Button type="submit" loading={busy} disabled={!email || !password}>
        {submitLabel}
      </Button>
    </form>
  );
}
