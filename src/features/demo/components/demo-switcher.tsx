"use client";

import { useState, useSyncExternalStore } from "react";
import { FlaskConical } from "lucide-react";
import { DEMO_ROLES, DEMO_ROLE_COOKIE, isDemoRole, type DemoRole } from "../roles";
import { enterDemoRole } from "./demo-login";
import styles from "./demo-switcher.module.css";

function roleFromCookies(cookies: string): DemoRole | null {
  const match = cookies
    .split("; ")
    .find((entry) => entry.startsWith(`${DEMO_ROLE_COOKIE}=`));
  const value = match?.slice(DEMO_ROLE_COOKIE.length + 1);
  return isDemoRole(value) ? value : null;
}
const noSubscription = () => () => {};

/**
 * Selector de rol del entorno demo: cambia de cliente a empleado, administrador o Mega Admin sin cerrar sesión a mano.
 * Solo se monta cuando el servidor permite el acceso demo (sandbox o local); en los portales reales no existe.
 */
export function DemoSwitcher({ roles }: { roles?: DemoRole[] }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<DemoRole | null>(null);
  const [error, setError] = useState("");
  // La cookie solo rotula el rol activo; en el servidor no existe y el rótulo queda genérico hasta hidratar.
  const role = roleFromCookies(
    useSyncExternalStore(noSubscription, () => document.cookie, () => ""),
  );

  async function change(next: DemoRole) {
    setBusy(next);
    setError("");
    try {
      window.location.assign(await enterDemoRole(next));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos cambiar de rol.");
      setBusy(null);
    }
  }

  const active = DEMO_ROLES.find((entry) => entry.role === role);
  return (
    <div className={styles.root} data-demo-switcher>
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={open}
        aria-controls="demo-roles"
        onClick={() => setOpen((value) => !value)}
      >
        <FlaskConical size={18} aria-hidden="true" />
        <span>{active ? `Demo · ${active.label}` : "Demo · elegir rol"}</span>
      </button>
      {open && (
        <div id="demo-roles" className={styles.menu} role="group" aria-label="Cambiar de rol">
          {DEMO_ROLES.filter((entry) => !roles || roles.includes(entry.role)).map(({ role: value, label, hint }) => (
            <button
              key={value}
              type="button"
              className={styles.option}
              aria-current={value === role ? "true" : undefined}
              disabled={busy !== null}
              onClick={() => change(value)}
            >
              <strong>{busy === value ? "Entrando…" : label}</strong>
              <span>{hint}</span>
            </button>
          ))}
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          <p className={styles.note}>Datos ficticios en una base aislada.</p>
        </div>
      )}
    </div>
  );
}
