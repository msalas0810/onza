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
import { adoptCart } from "@/features/orders/cart-store";
import { PhoneLogin } from "./phone-login";
type Mode = "in" | "up";
const callback = (next: string) =>
  `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
/**
 * Acceso del cliente: Google abierto a cualquier cuenta. El correo con contraseña solo se muestra donde `emailLogin` lo permite
 * (sandbox, local o `CUSTOMER_EMAIL_LOGIN=true` mientras Google no esté configurado).
 */
export function AuthForm({ next, notice, googleClientId, emailLogin = true, phoneLogin = false, hideGoogleWhenUnavailable = false }: { next: string; notice?: string; googleClientId: string | null; emailLogin?: boolean; phoneLogin?: boolean; hideGoogleWhenUnavailable?: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState(notice ?? "");
  const [busy, setBusy] = useState(false);
  const up = mode === "up";
  // Si quien entra venía como invitado, su carrito pasa a su cuenta (los pedidos los traslada el servidor).
  const guestId = useRef<string | null>(null);
  useEffect(() => {
    browserDb().auth.getUser().then(({ data }) => {
      guestId.current = data.user?.is_anonymous ? data.user.id : null;
      // El servidor firma el id del invitado: sirve aunque la cuenta se confirme después por correo.
      if (guestId.current) void fetch("/api/auth/guest-ticket", { method: "POST" }).catch(() => undefined);
    }).catch(() => undefined);
  }, []);
  /** Después de entrar: pedidos (servidor, con el comprobante) y carrito (este dispositivo) del invitado pasan a la cuenta. */
  async function afterSignIn() {
    if (!guestId.current) return;
    await fetch("/api/auth/guest-ticket/claim", { method: "POST" }).catch(() => undefined);
    const { data } = await browserDb().auth.getUser();
    adoptCart(guestId.current, data.user?.id ?? null);
  }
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
        if (data.session) {
          await afterSignIn();
          router.replace(next);
        } else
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
        await afterSignIn();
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
    <>
      <div className="stack tight">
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
            <h2 className="email-title">
              {up ? "Creá tu cuenta" : "Ingresá con tu correo"}
            </h2>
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
              {up ? "Crear cuenta" : "Ingresar"}
            </Button>
            {!up && (
              <Link
                className="link-button"
                href="/recuperar"
              >
                ¿Olvidaste tu contraseña?
              </Link>
            )}
            <p className="switch-mode">
              {up ? "¿Ya tenés cuenta?" : "¿No tenés cuenta?"}{" "}
              <button
                type="button"
                className="link-button"
                onClick={() => {
                  setMode(up ? "in" : "up");
                  setError("");
                }}
              >
                {up ? "Ingresá" : "Creá una"}
              </button>
            </p>
          </form>
        </div>
      </details>
      )}
    </>
  );
}
export { safeNext };
