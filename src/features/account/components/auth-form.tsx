"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { GoogleSignIn } from "@/components/ui/google-sign-in";
import { browserDb } from "@/lib/supabase/browser";
import { Button, TextField } from "@/components/ui/primitives";
import { errorMessage } from "@/lib/errors";
import { safeNext } from "@/lib/access-policy";
import { authErrorMessage } from "../auth-errors";
type Mode = "in" | "up";
const callback = (next: string) =>
  `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
export function AuthForm({ next, notice, googleClientId }: { next: string; notice?: string; googleClientId: string | null }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState(notice ?? "");
  const [busy, setBusy] = useState(false);
  const up = mode === "up";
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (up && password.length < 8)
      return setError("Usá al menos 8 caracteres.");
    if (up && password !== confirm)
      return setError("Las contraseñas no coinciden.");
    setBusy(true);
    try {
      const db = browserDb();
      if (up) {
        const { data, error: e } = await db.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: callback(next) },
        });
        if (e) throw e;
        if (data.session) router.replace(next);
        else
          router.replace(
            `/confirmar?email=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}`,
          );
      } else {
        const { error: e } = await db.auth.signInWithPassword({
          email,
          password,
        });
        if (e)
          throw new Error(
            /not confirmed/i.test(e.message)
              ? "Confirmá tu correo antes de ingresar."
              : e.status && e.status >= 500
                ? "CONNECTION_ERROR"
                : "Correo o contraseña incorrectos.",
          );
        router.replace(next);
      }
      router.refresh();
    } catch (e) {
      // Los errores del ingreso ya vienen redactados; los del registro se traducen por el código de Supabase.
      setError(
        e instanceof Error && /SUPABASE_NOT_CONFIGURED|CONNECTION_ERROR/.test(e.message)
          ? errorMessage(e)
          : e instanceof Error && /^(Correo|Confirmá)/.test(e.message)
            ? e.message
            : authErrorMessage(e),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="stack tight">
      <form className="stack tight" onSubmit={submit} noValidate aria-label={up ? "Crear cuenta" : "Ingresar"}>
        <TextField
          label="Correo"
          type="email"
          autoComplete={up ? "email" : "username"}
          inputMode="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          label="Contraseña"
          type="password"
          autoComplete={up ? "new-password" : "current-password"}
          required
          hint={up ? "Al menos 8 caracteres." : undefined}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {up && (
          <TextField
            label="Confirmá la contraseña"
            type="password"
            autoComplete="new-password"
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        )}
        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" loading={busy}>
          {up ? "Crear cuenta" : "Entrar"}
        </Button>
      </form>
      <GoogleSignIn
        clientId={googleClientId}
        scope="customer"
        next={next}
        onSuccess={(to) => {
          router.replace(to);
          router.refresh();
        }}
      />
      <p className="switch-mode">
        <button
          type="button"
          className="link-button"
          onClick={() => {
            setMode(up ? "in" : "up");
            setError("");
          }}
        >
          {up ? "Ya tengo cuenta" : "Crear cuenta"}
        </button>
        {!up && (
          <>
            {" · "}
            <Link className="link-button" href="/recuperar">
              Olvidé mi contraseña
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
export { safeNext };
