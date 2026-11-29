"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { browserDb } from "@/lib/supabase/browser";
import { GoogleSignIn } from "@/components/ui/google-sign-in";
import { PasswordSignIn } from "@/features/account/components/password-sign-in";
import { Button, Notice, TextField } from "@/components/ui/primitives";
import styles from "./platform.module.css";

/**
 * Inicio de sesión de los portales de plataforma y de empresa. Con Google, y con contraseña solo si la demo lo permite
 * (`STAFF_PASSWORD_LOGIN`, reflejo del flag 045 de la base, que es quien decide de verdad).
 * La autorización la decide el servidor (operador único o correo autorizado por un establecimiento); esta pantalla no concede nada.
 * El operador con segundo factor activo escribe además el código de 6 dígitos justo después de entrar con Google.
 */
export function PortalLogin({ mode, next, notice, googleClientId, passwordEnabled = false }: { mode: "operator" | "company"; next: string; notice?: string; googleClientId: string | null; passwordEnabled?: boolean }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"google" | "code">("google");
  const [error, setError] = useState(notice ?? "");
  const [busy, setBusy] = useState(false);

  async function afterGoogle() {
    if (mode === "operator") {
      // Si no se puede consultar el nivel de verificación se sigue sin segundo factor (solo lectura): nunca se concede de más.
      const level = await browserDb().auth.mfa.getAuthenticatorAssuranceLevel().catch(() => null);
      if (level?.data?.nextLevel === "aal2" && level.data.currentLevel === "aal1") return setStep("code");
    }
    router.replace(next);
    router.refresh();
  }

  async function verify(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const db = browserDb();
    const { data: factors } = await db.auth.mfa.listFactors();
    const factor = factors?.totp.find((f) => f.status === "verified");
    if (!factor) {
      setBusy(false);
      return setError("No encontramos un segundo factor activo.");
    }
    const { error: verifyError } = await db.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.trim() });
    setBusy(false);
    if (verifyError) return setError("El código no es válido o venció. Intente con el siguiente.");
    router.replace(next);
    router.refresh();
  }

  if (step === "code") {
    return (
      <div className={styles.auth}>
        <form className={styles.authBox} onSubmit={verify} noValidate>
          <h1>Segundo factor</h1>
          <p className={styles.muted}>Ingrese el código de 6 dígitos de su aplicación de autenticación.</p>
          <TextField label="Código de verificación" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} autoFocus required />
          {error && (
            <div aria-live="polite">
              <Notice tone="danger" title="No pudimos verificar">{error}</Notice>
            </div>
          )}
          <Button type="submit" loading={busy} disabled={code.trim().length !== 6}>Verificar</Button>
        </form>
      </div>
    );
  }

  return (
    <div className={styles.auth}>
      <div className={styles.authBox}>
        <h1>{mode === "operator" ? "Mega admin" : "Tu negocio"}</h1>
        {error && (
          <div aria-live="polite">
            <Notice tone="danger" title="Aviso">{error}</Notice>
          </div>
        )}
        {passwordEnabled && <PasswordSignIn onSuccess={afterGoogle} />}
        {!passwordEnabled && !googleClientId && (
          <Notice tone="warning" title="Acceso no disponible">Este entorno no tiene un método de acceso configurado.</Notice>
        )}
        <GoogleSignIn clientId={googleClientId} scope={mode === "operator" ? "operator" : "company"} next={next} onSuccess={afterGoogle} />
      </div>
    </div>
  );
}
