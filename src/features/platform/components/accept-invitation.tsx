"use client";
import { formatDay } from "@/lib/format";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { GoogleSignIn } from "@/components/ui/google-sign-in";
import { Notice } from "@/components/ui/primitives";
import { ROLE_LABELS, type OrgRole } from "../schemas";
import styles from "./platform.module.css";

type Info = { email: string; role: OrgRole; organization: string; expires_at: string; account_exists: boolean };

/**
 * Aceptación de una invitación: SOLO con Google. La invitación está atada al correo al que se envió: otra cuenta de Google
 * no entra (el servidor no abre sesión a correos sin membresía ni invitación) y la base rechaza aceptar con otro correo.
 */
export function AcceptInvitation({ token, googleClientId }: { token: string; googleClientId: string | null }) {
  const router = useRouter();
  const [info, setInfo] = useState<Info | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "invalid">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    fetch("/api/panel/invitations/lookup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) })
      .then(async (res) => ({ ok: res.ok, body: await res.json().catch(() => null) }))
      .then(({ ok, body }) => {
        if (!alive) return;
        if (ok && body?.data) { setInfo(body.data as Info); setState("ready"); } else setState("invalid");
      });
    return () => { alive = false; };
  }, [token]);

  // Con la sesión de Google ya abierta, la invitación se acepta sola.
  async function acceptAfterGoogle() {
    setError("");
    const res = await fetch("/api/panel/invitations/accept-self", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
    const body = await res.json().catch(() => null);
    if (!res.ok) return setError(body?.message ?? "No pudimos aceptar la invitación con esta cuenta de Google.");
    router.replace("/panel");
    router.refresh();
  }

  return (
    <div className={styles.auth}>
      <div className={styles.authBox}>
        <h1 className="title-dot">Invitación a Onza</h1>
        {state === "loading" && <p>Verificando la invitación…</p>}
        {state === "invalid" && <Notice tone="danger" title="Invitación no válida">La invitación no existe, ya se usó o venció. Pida una nueva a quien se la envió.</Notice>}
        {state === "ready" && info && (
          <div className={styles.stack}>
            <p>Lo invitaron a <strong>{info.organization}</strong> como <strong>{ROLE_LABELS[info.role] ?? info.role}</strong>.</p>
            <p className={styles.muted}>Entre con la cuenta de Google <strong>{info.email}</strong>. La invitación vence el {formatDay(info.expires_at)}.</p>
            <GoogleSignIn clientId={googleClientId} scope="company" next={`/panel/invitacion/${token}`} onSuccess={acceptAfterGoogle} />
            {error && <div aria-live="polite"><Notice tone="danger" title="No se pudo completar">{error}</Notice></div>}
          </div>
        )}
      </div>
    </div>
  );
}
