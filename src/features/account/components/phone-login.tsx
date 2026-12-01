"use client";
import { useEffect, useState } from "react";
import { Smartphone } from "lucide-react";
import { Button, TextField } from "@/components/ui/primitives";
import { PHONE_COUNTRIES } from "@/lib/auth/phone";

const MESSAGES: Record<string, string> = {
  INVALID_PHONE: "Revisá el número: en Costa Rica son 8 dígitos (por ejemplo 8888 7777).",
  INVALID_CODE: "El código no es correcto. Revisalo e intentá de nuevo.",
  CODE_EXPIRED: "El código venció. Pedí uno nuevo.",
  RESEND_TOO_SOON: "Esperá un momento antes de pedir otro código.",
  RATE_LIMITED: "Pediste demasiados códigos. Intentá de nuevo en unos minutos.",
  TOO_MANY_ATTEMPTS: "Demasiados intentos con este número. Esperá 10 minutos.",
  PHONE_UNAVAILABLE: "Por ahora no podemos enviar códigos por SMS. Entrá con Google o como invitado.",
};
const generic = "No pudimos completar el acceso. Intentá de nuevo en un momento.";

/**
 * Acceso con el teléfono: el servidor envía un código de 6 dígitos por SMS (límites por número e IP en la base) y lo verifica.
 * Si quien entra venía como invitado, sus pedidos pasan a la cuenta (comprobante firmado del servidor).
 */
export function PhoneLogin({ next, onSignedIn }: { next: string; onSignedIn: (redirect: string) => Promise<void> | void }) {
  const [country, setCountry] = useState("+506");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function call(path: string, payload: Record<string, unknown>) {
    const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const body = (await response.json().catch(() => null)) as { error?: string; phone?: string; resendIn?: number; redirect?: string } | null;
    if (!response.ok) throw new Error(MESSAGES[body?.error ?? ""] ?? generic);
    return body ?? {};
  }

  async function send(event?: React.FormEvent) {
    event?.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = await call("/api/auth/phone/send", { country, phone });
      setSentTo(body.phone ?? phone);
      setWait(body.resendIn ?? 60);
      setCode("");
    } catch (e) {
      setError(e instanceof Error ? e.message : generic);
    } finally {
      setBusy(false);
    }
  }

  async function verify(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = await call("/api/auth/phone/verify", { country, phone, code, next });
      await onSignedIn(body.redirect ?? next);
    } catch (e) {
      setError(e instanceof Error ? e.message : generic);
      setBusy(false);
    }
  }

  return (
    <details className="email-access">
      <summary className="btn secondary auth-provider">
        <Smartphone size={20} aria-hidden="true" />
        Continuar con teléfono
      </summary>
      <div className="email-fields">
        {!sentTo ? (
          <form className="stack tight" onSubmit={send} noValidate>
            <h2 className="email-title">Te enviamos un código por SMS</h2>
            <div className="phone-row">
              <select aria-label="Código de país" value={country} onChange={(e) => setCountry(e.target.value)}>
                {PHONE_COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>{c.label}</option>
                ))}
              </select>
              <input
                aria-label="Número de teléfono"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                placeholder={country === "+506" ? "8888 7777" : "Número"}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            {error && <p className="notice error" role="alert">{error}</p>}
            <Button type="submit" loading={busy}>Enviar código</Button>
          </form>
        ) : (
          <form className="stack tight" onSubmit={verify} noValidate>
            <h2 className="email-title">Escribí el código que enviamos a {sentTo}</h2>
            <TextField
              label="Código de 6 dígitos"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            />
            {error && <p className="notice error" role="alert">{error}</p>}
            <Button type="submit" loading={busy} disabled={code.length !== 6}>Entrar</Button>
            <Button type="button" variant="secondary" disabled={wait > 0 || busy} onClick={() => send()}>
              {wait > 0 ? `Reenviar código en ${wait} s` : "Reenviar código"}
            </Button>
            <button type="button" className="link-button" onClick={() => { setSentTo(null); setError(""); }}>
              Cambiar número
            </button>
          </form>
        )}
      </div>
    </details>
  );
}
