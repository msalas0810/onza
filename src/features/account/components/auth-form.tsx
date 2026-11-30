"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { GoogleSignIn } from "@/components/ui/google-sign-in";
import { Mail, UserRound } from "lucide-react";
import { browserDb } from "@/lib/supabase/browser";
import { Button, TextField } from "@/components/ui/primitives";
import { errorMessage } from "@/lib/errors";
import { safeNext } from "@/lib/access-policy";
import { authErrorMessage } from "../auth-errors";

type Db = ReturnType<typeof browserDb>;

const callback = (next: string) =>
  `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

const confirmPath = (email: string, next: string) =>
  `/confirmar?email=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}`;

/** Errores de ingreso que no revelan si el correo existe: se muestran tal cual. */
function isWrongCredentials(message: string) {
  return /invalid login credentials/i.test(message);
}

/**
 * Entrada única de cuenta de cliente. Un correo nuevo crea la cuenta; uno existente ingresa. Si el usuario actual es invitado,
 * la misma cuenta se convierte (mismo id): el carrito y los pedidos del invitado siguen siendo suyos.
 */
export function AuthForm({
  next: rawNext,
  notice,
  googleClientId,
}: {
  next: string;
  notice?: string;
  googleClientId: string | null;
}) {
  const router = useRouter();
  const next = safeNext(rawNext);
  const [showEmail, setShowEmail] = useState(Boolean(notice));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(notice ?? "");
  const [busy, setBusy] = useState<null | "email" | "guest" | "apple">(null);

  const done = (to: string) => {
    router.replace(to);
    router.refresh();
  };

  async function guestSession(db: Db) {
    const { data } = await db.auth.getUser();
    if (data.user) return; // Ya hay sesión (invitada o de cliente): se conserva.
    const { error: e } = await db.auth.signInAnonymously();
    if (e) throw e;
  }

  async function enterAsGuest() {
    setError("");
    setBusy("guest");
    try {
      await guestSession(browserDb());
      done(next);
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function continueWithApple() {
    setError("");
    setBusy("apple");
    try {
      const { error: e } = await browserDb().auth.signInWithOAuth({
        provider: "apple",
        options: { redirectTo: callback(next) },
      });
      if (e) throw e;
    } catch {
      setError("No pudimos abrir Apple. Probá con otra opción.");
      setBusy(null);
    }
  }

  /** Invitado con correo nuevo: convierte la cuenta invitada en cuenta de correo (mismo usuario, mismo carrito). */
  async function upgradeGuest(db: Db) {
    const { data, error: e } = await db.auth.updateUser(
      { email, password },
      { emailRedirectTo: callback(next) },
    );
    if (e) throw e;
    if (data.user && !data.user.email_confirmed_at) return router.replace(confirmPath(email, next));
    return done(next);
  }

  /** Correo existente: ingresa. Correo nuevo: crea la cuenta. Ambos casos son el mismo formulario. */
  async function signInOrCreate(db: Db) {
    const { error: signInError } = await db.auth.signInWithPassword({ email, password });
    if (!signInError) return done(next);
    if (/not confirmed/i.test(signInError.message))
      return router.replace(confirmPath(email, next));
    if (!isWrongCredentials(signInError.message)) throw signInError;

    const { data, error: e } = await db.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: callback(next) },
    });
    if (e) throw e;
    // Con el correo ya registrado, Supabase responde sin identidades: no se revela la existencia, pero no se crea nada.
    if (data.user && data.user.identities?.length === 0)
      return setError("Ese correo ya tiene cuenta y la contraseña no coincide. Revisala o recuperala.");
    if (data.session) return done(next);
    return router.replace(confirmPath(email, next));
  }

  async function submitEmail(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (password.length < 8) return setError("Usá al menos 8 caracteres.");
    setBusy("email");
    try {
      const db = browserDb();
      const { data } = await db.auth.getUser();
      if (data.user?.is_anonymous) await upgradeGuest(db);
      else await signInOrCreate(db);
    } catch (e) {
      setError(
        e instanceof Error && /SUPABASE_NOT_CONFIGURED|CONNECTION_ERROR/.test(e.message)
          ? errorMessage(e)
          : authErrorMessage(e),
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="stack tight">
        <Button
          className="auth-provider"
          variant="secondary"
          loading={busy === "apple"}
          onClick={continueWithApple}
        >
          <span className="auth-icon auth-icon-apple" aria-hidden="true" />
          Continuar con Apple
        </Button>
        {googleClientId ? (
          <GoogleSignIn
            clientId={googleClientId}
            scope="customer"
            next={next}
            onSuccess={(to) => done(to)}
          />
        ) : (
          <Button
            className="auth-provider"
            variant="secondary"
            onClick={() => setError("No pudimos abrir Google. Probá con otra opción.")}
          >
            <span className="auth-icon auth-icon-google" aria-hidden="true" />
            Continuar con Google
          </Button>
        )}
        <details className="email-access" open={showEmail || undefined}>
          <summary
            className="btn secondary auth-provider"
            onClick={(event) => {
              event.preventDefault();
              setShowEmail((open) => !open);
            }}
          >
            <Mail size={20} aria-hidden="true" />
            Continuar con correo
          </summary>
          <div className="email-fields">
            <form className="stack tight" onSubmit={submitEmail} noValidate>
              <h2 className="email-title">Ingresá o creá tu cuenta</h2>
              <TextField
                label="Correo"
                type="email"
                autoComplete="username"
                inputMode="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <TextField
                label="Contraseña"
                type="password"
                autoComplete="current-password"
                required
                hint="Al menos 8 caracteres."
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              {error && (
                <p className="notice error" role="alert">
                  {error}
                </p>
              )}
              <Button type="submit" loading={busy === "email"}>
                Continuar
              </Button>
              <Link className="link-button" href="/recuperar">
                ¿Olvidaste tu contraseña?
              </Link>
            </form>
          </div>
        </details>
        <Button
          className="auth-provider"
          variant="secondary"
          loading={busy === "guest"}
          onClick={enterAsGuest}
        >
          <UserRound size={20} aria-hidden="true" />
          Entrar como invitado
        </Button>
      </div>
      {!showEmail && error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
