"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { GoogleSignIn } from "@/components/ui/google-sign-in";
import { Mail } from "lucide-react";
import { browserDb } from "@/lib/supabase/browser";
import { Button, TextField } from "@/components/ui/primitives";
import { errorMessage } from "@/lib/errors";
import { safeNext } from "@/lib/access-policy";
import { authErrorMessage } from "../auth-errors";
import { adoptCart, rememberGuestCart } from "@/features/orders/cart-store";
import { PhoneLogin } from "./phone-login";

const callback = (next: string) =>
  `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
const confirmPath = (email: string, next: string) =>
  `/confirmar?email=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}`;

/**
 * Acceso del cliente: Apple (cuando el proveedor está configurado), Google y correo con contraseña. El correo es un solo
 * formulario: ingresa si la cuenta existe y la crea si no. Registrarse es opcional para comprar; sirve para acumular puntos.
 * Quien venía como invitado conserva sus pedidos (comprobante firmado + servidor) y su carrito (este dispositivo).
 */
export function AuthForm({
  next,
  notice,
  googleClientId,
  emailLogin = true,
  appleLogin = false,
  phoneLogin = false,
  hideGoogleWhenUnavailable = false,
}: {
  next: string;
  notice?: string;
  googleClientId: string | null;
  emailLogin?: boolean;
  appleLogin?: boolean;
  phoneLogin?: boolean;
  hideGoogleWhenUnavailable?: boolean;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(notice ?? "");
  const [busy, setBusy] = useState<null | "email" | "apple">(null);
  const guestId = useRef<string | null>(null);
  useEffect(() => {
    browserDb().auth.getUser().then(({ data }) => {
      guestId.current = data.user?.is_anonymous ? data.user.id : null;
      // El servidor firma el id del invitado: sirve aunque la cuenta se confirme después por correo o vuelva desde Apple.
      if (guestId.current) void fetch("/api/auth/guest-ticket", { method: "POST" }).catch(() => undefined);
    }).catch(() => undefined);
  }, []);

  /** Después de entrar sin salir de la página: pedidos (servidor, con el comprobante) y carrito del invitado pasan a la cuenta. */
  async function finish(to: string) {
    if (guestId.current) {
      await fetch("/api/auth/guest-ticket/claim", { method: "POST" }).catch(() => undefined);
      const { data } = await browserDb().auth.getUser();
      adoptCart(guestId.current, data.user?.id ?? null);
    }
    router.replace(to);
    router.refresh();
  }

  async function continueWithApple() {
    setError("");
    setBusy("apple");
    rememberGuestCart(guestId.current);
    const { error: e } = await browserDb().auth.signInWithOAuth({
      provider: "apple",
      options: { redirectTo: callback(next) },
    });
    if (e) {
      setError("No pudimos abrir Apple. Probá con otra opción.");
      setBusy(null);
    }
  }

  /** Correo existente: ingresa. Correo nuevo: crea la cuenta (con confirmación por correo). */
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (password.length < 8) return setError("Usá al menos 8 caracteres.");
    setBusy("email");
    rememberGuestCart(guestId.current);
    try {
      const db = browserDb();
      const { error: signInError } = await db.auth.signInWithPassword({ email, password });
      if (!signInError) return await finish(next);
      if (/not confirmed/i.test(signInError.message)) return router.replace(confirmPath(email, next));
      if (signInError.status && signInError.status >= 500) throw new Error("CONNECTION_ERROR");
      if (!/invalid login credentials/i.test(signInError.message)) throw signInError;
      const { data, error: e } = await db.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: callback(next) },
      });
      if (e) throw e;
      // Con el correo ya registrado, Supabase responde sin identidades: no se crea nada ni se revela más.
      if (data.user && data.user.identities?.length === 0)
        return setError("Ese correo ya tiene cuenta y la contraseña no coincide. Revisala o recuperala.");
      if (data.session) return await finish(next);
      router.replace(confirmPath(email, next));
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
        {appleLogin && (
          <Button className="auth-provider" variant="secondary" loading={busy === "apple"} onClick={continueWithApple}>
            <span className="auth-icon auth-icon-apple" aria-hidden="true" />
            Continuar con Apple
          </Button>
        )}
        <GoogleSignIn
          clientId={googleClientId}
          scope="customer"
          hideWhenUnavailable={hideGoogleWhenUnavailable}
          next={next}
          onSuccess={async (to) => {
            const { data } = await browserDb().auth.getUser();
            adoptCart(guestId.current, data.user?.id ?? null);
            router.replace(to);
            router.refresh();
          }}
        />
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
      {emailLogin && (
        <details className="email-access" open={notice ? true : undefined}>
          <summary className="btn secondary auth-provider">
            <Mail size={20} aria-hidden="true" />
            Continuar con correo
          </summary>
          <div className="email-fields">
            <form className="stack tight" onSubmit={submit} noValidate>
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
      )}
      {!emailLogin && error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
export { safeNext };
