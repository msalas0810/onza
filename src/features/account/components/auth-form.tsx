"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { GoogleSignIn } from "@/components/ui/google-sign-in";
import { browserDb } from "@/lib/supabase/browser";
import { Button, TextField } from "@/components/ui/primitives";
import { errorMessage } from "@/lib/errors";
import { safeNext } from "@/lib/access-policy";
import { authErrorMessage } from "../auth-errors";
import { adoptCart, rememberGuestCart } from "@/features/orders/cart-store";
import { PhoneLogin } from "./phone-login";

export type AuthMode = "inicio" | "crear" | "entrar";

const callback = (next: string) => `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
const confirmPath = (email: string, next: string) =>
  `/confirmar?email=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}`;

/** Contraseña con botón para mostrarla (44×44): en el teléfono evita errores de tipeo sin pedirla dos veces. */
export function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
  hint,
  error,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  hint?: string;
  error?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="password-field">
      <TextField
        label={label}
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        autoCapitalize="none"
        spellCheck={false}
        required
        hint={hint}
        error={error}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <button
        type="button"
        className="password-toggle"
        aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
        aria-pressed={visible}
        onClick={() => setVisible((v) => !v)}
      >
        {visible ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
      </button>
    </div>
  );
}

/**
 * Acceso del cliente. Tres vistas en la misma pantalla:
 * - inicio: Google, Apple («Próximamente» hasta configurar el proveedor), «Crear cuenta» y «Entrar».
 * - crear: correo + contraseña nueva → correo de confirmación → alta en tres pasos (/onboarding), volviendo al destino.
 * - entrar: correo o @usuario + contraseña, resuelto en el servidor (/api/auth/password). Nunca crea cuentas.
 * Quien venía como invitado conserva sus pedidos (servidor) y su carrito (este dispositivo).
 */
export function AuthForm({
  next,
  notice,
  googleClientId,
  appleLogin = false,
  phoneLogin = false,
  initialMode = "inicio",
}: {
  next: string;
  notice?: string;
  googleClientId: string | null;
  appleLogin?: boolean;
  phoneLogin?: boolean;
  initialMode?: AuthMode;
}) {
  const router = useRouter();
  const [mode, setModeState] = useState<AuthMode>(initialMode);
  const [identifier, setIdentifier] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(notice ?? "");
  const [busy, setBusy] = useState<null | "form" | "apple">(null);
  const guestId = useRef<string | null>(null);
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    browserDb()
      .auth.getUser()
      .then(({ data }) => {
        guestId.current = data.user?.is_anonymous ? data.user.id : null;
        // El servidor firma el id del invitado: sirve aunque la cuenta se confirme después por correo o vuelva desde Apple.
        if (guestId.current) void fetch("/api/auth/guest-ticket", { method: "POST" }).catch(() => undefined);
      })
      .catch(() => undefined);
  }, []);

  /** Cambia de vista sin recargar y deja el modo en la URL (atrás del navegador y enlaces directos funcionan). */
  function setMode(value: AuthMode) {
    setError("");
    setPassword("");
    setModeState(value);
    const url = new URL(window.location.href);
    if (value === "inicio") url.searchParams.delete("modo");
    else url.searchParams.set("modo", value);
    window.history.replaceState(null, "", url);
    requestAnimationFrame(() => title.current?.focus());
  }

  /** Después de entrar sin salir de la página: carrito del invitado a la cuenta y al destino. */
  async function finish(to: string) {
    const { data } = await browserDb().auth.getUser();
    adoptCart(guestId.current, data.user?.id ?? null);
    router.replace(to);
    router.refresh();
  }

  async function signIn(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (!identifier.trim()) return setError("Escribí tu correo o tu @usuario.");
    if (password.length < 8) return setError("La contraseña tiene al menos 8 caracteres.");
    setBusy("form");
    rememberGuestCart(guestId.current);
    try {
      const response = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password, next }),
      });
      const body = (await response.json().catch(() => ({}))) as { redirect?: string; error?: string; email?: string };
      if (response.ok && body.redirect) return await finish(body.redirect);
      if (body.error === "EMAIL_NOT_CONFIRMED" && body.email) return router.replace(confirmPath(body.email, next));
      setError(errorMessage(new Error(body.error ?? "CONNECTION_ERROR")));
    } catch {
      setError(errorMessage(new Error("CONNECTION_ERROR")));
    } finally {
      setBusy(null);
    }
  }

  async function signUp(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError("Escribí un correo válido.");
    if (password.length < 8) return setError("Usá al menos 8 caracteres.");
    setBusy("form");
    rememberGuestCart(guestId.current);
    try {
      const { data, error: e } = await browserDb().auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo: callback(next) },
      });
      if (e) throw e;
      // Con el correo ya registrado, Supabase responde sin identidades: no se crea nada ni se revela más.
      if (data.user && data.user.identities?.length === 0) {
        setIdentifier(email.trim());
        setMode("entrar");
        return setError("Ese correo ya tiene cuenta. Entrá con tu contraseña o recuperala.");
      }
      if (data.session) {
        if (guestId.current) await fetch("/api/auth/guest-ticket/claim", { method: "POST" }).catch(() => undefined);
        return await finish(`/onboarding?next=${encodeURIComponent(next)}`);
      }
      router.replace(confirmPath(email.trim(), next));
    } catch (e) {
      setError(
        e instanceof Error && /SUPABASE_NOT_CONFIGURED|CONNECTION_ERROR/.test(e.message) ? errorMessage(e) : authErrorMessage(e),
      );
    } finally {
      setBusy(null);
    }
  }

  async function continueWithApple() {
    setError("");
    setBusy("apple");
    rememberGuestCart(guestId.current);
    const { error: e } = await browserDb().auth.signInWithOAuth({ provider: "apple", options: { redirectTo: callback(next) } });
    if (e) {
      setError("No pudimos abrir Apple. Probá con otra opción.");
      setBusy(null);
    }
  }

  const alert = error && (
    <p className="notice error" role="alert">
      {error}
    </p>
  );

  if (mode === "entrar")
    return (
      <form className="stack tight email-fields" onSubmit={signIn} noValidate>
        <button type="button" className="auth-back" onClick={() => setMode("inicio")}>
          <ArrowLeft size={18} aria-hidden="true" /> Otras opciones
        </button>
        <h2 className="email-title" tabIndex={-1} ref={title}>
          Entrar
        </h2>
        <TextField
          label="Correo o @usuario"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
        />
        <PasswordField label="Contraseña" autoComplete="current-password" value={password} onChange={setPassword} />
        {alert}
        <Button type="submit" loading={busy === "form"}>
          Entrar
        </Button>
        <Link className="link-button" href={`/recuperar?next=${encodeURIComponent(next)}`}>
          ¿Olvidaste tu contraseña?
        </Link>
        <p className="switch-mode">
          ¿No tenés cuenta?{" "}
          <button type="button" className="link-button" onClick={() => setMode("crear")}>
            Crear cuenta
          </button>
        </p>
      </form>
    );

  if (mode === "crear")
    return (
      <form className="stack tight email-fields" onSubmit={signUp} noValidate>
        <button type="button" className="auth-back" onClick={() => setMode("inicio")}>
          <ArrowLeft size={18} aria-hidden="true" /> Otras opciones
        </button>
        <h2 className="email-title" tabIndex={-1} ref={title}>
          Crear cuenta
        </h2>
        <TextField
          label="Correo"
          type="email"
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <PasswordField
          label="Contraseña nueva"
          autoComplete="new-password"
          hint="Al menos 8 caracteres."
          value={password}
          onChange={setPassword}
        />
        {alert}
        <Button type="submit" loading={busy === "form"}>
          Crear cuenta
        </Button>
        <p className="hint auth-next-step">Te mandamos un correo para confirmarla. Después: nombre, @usuario y fecha de nacimiento.</p>
        <p className="switch-mode">
          ¿Ya tenés cuenta?{" "}
          <button type="button" className="link-button" onClick={() => setMode("entrar")}>
            Entrar
          </button>
        </p>
      </form>
    );

  return (
    <>
      <div className="stack tight auth-providers">
        <GoogleSignIn
          clientId={googleClientId}
          scope="customer"
          hideWhenUnavailable
          next={next}
          onSuccess={async (to) => {
            const { data } = await browserDb().auth.getUser();
            adoptCart(guestId.current, data.user?.id ?? null);
            router.replace(to);
            router.refresh();
          }}
        />
        {appleLogin ? (
          <Button className="auth-provider" variant="secondary" loading={busy === "apple"} onClick={continueWithApple}>
            <span className="auth-icon auth-icon-apple" aria-hidden="true" />
            Continuar con Apple
          </Button>
        ) : (
          <button type="button" className="btn secondary auth-provider" disabled aria-describedby="apple-soon">
            <span className="auth-icon auth-icon-apple" aria-hidden="true" />
            Continuar con Apple
            <span className="soon" id="apple-soon">
              Próximamente
            </span>
          </button>
        )}
      </div>
      {phoneLogin && (
        <PhoneLogin
          next={next}
          onSignedIn={async (to) => {
            const { data } = await browserDb().auth.getUser();
            adoptCart(guestId.current, data.user?.id ?? null);
            router.replace(to);
            router.refresh();
          }}
        />
      )}
      <div className="auth-choices">
        <Button onClick={() => setMode("crear")}>
          Crear cuenta
        </Button>
        <Button variant="secondary" onClick={() => setMode("entrar")}>
          Entrar
        </Button>
      </div>
      {alert}
    </>
  );
}
export { safeNext };
