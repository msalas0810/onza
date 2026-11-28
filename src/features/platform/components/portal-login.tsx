"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { browserDb } from "@/lib/supabase/browser";
import { startGoogleSignIn } from "@/lib/auth/google";
import { Button, Notice, TextField } from "@/components/ui/primitives";
import styles from "./platform.module.css";

/**
 * Inicio de sesión de los portales de plataforma y de empresa. SOLO con Google: no hay contraseñas de Onza.
 * La autorización la decide el servidor (operador único o membresía de la empresa); esta pantalla no concede nada.
 * El operador con segundo factor activo escribe además el código de 6 dígitos después de entrar con Google.
 */
export function PortalLogin({ mode, next, notice }: { mode: "operator" | "company"; next: string; notice?: string }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"google" | "code">("google");
  const [error, setError] = useState(notice ?? "");
  const [busy, setBusy] = useState(false);

  // Vuelta de Google: si la sesión necesita segundo factor, se pide el código antes de seguir.
  useEffect(() => {
    if (mode !== "operator") return;
    const db = browserDb();
    db.auth.mfa.getAuthenticatorAssuranceLevel().then(({ data }) => {
      if (data?.nextLevel === "aal2" && data.currentLevel === "aal1") setStep("code");
    }).catch(() => undefined);
  }, [mode]);

  async function google() {
    setBusy(true);
    setError("");
    const failure = await startGoogleSignIn(next);
    if (failure) {
      setBusy(false);
      setError(failure);
    }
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
        <h1>{mode === "operator" ? "Acceso de plataforma" : "Acceso de empresa"}</h1>
        <p className={styles.muted}>
          {mode === "operator"
            ? "Entre con la cuenta de Google autorizada para administrar la plataforma."
            : "Entre con el correo de Google que su empresa autorizó."}
        </p>
        {error && (
          <div aria-live="polite">
            <Notice tone="danger" title="No pudimos iniciar sesión">{error}</Notice>
          </div>
        )}
        <Button type="button" loading={busy} onClick={google}>Continuar con Google</Button>
      </div>
    </div>
  );
}
