import type { GoogleIdentity } from "./google-id-token";
import type { Portal } from "@/lib/portal";

/**
 * Inicio de sesión con Google, decisión por portal. Todo se decide en el servidor:
 *  - admin:    solo el correo del operador único (public.platform_is_operator_email). Nadie más obtiene sesión.
 *  - negocios: solo correos con membresía de empresa o de local, o con invitación pendiente (public.business_login_allowed).
 *              No se crea ninguna cuenta para un correo no autorizado.
 *  - clientes: cualquier cuenta de Google con correo verificado puede registrarse.
 * `scope` lo envía el navegador solo para saber qué pantalla se usó; con un portal fijo (ONZA_PORTAL) debe coincidir, y la
 * política que se aplica es SIEMPRE la del portal del despliegue, nunca la que pida el navegador.
 */
export type LoginScope = "operator" | "company" | "customer";
export const PORTAL_SCOPE: Record<Portal, LoginScope> = { admin: "operator", negocios: "company", clientes: "customer" };

export type LoginFailure = { ok: false; status: 400 | 401 | 403 | 500; code: "BAD_REQUEST" | "INVALID_TOKEN" | "NOT_AUTHORIZED" | "UNAVAILABLE" };
export type LoginSuccess = { ok: true; userId: string; email: string; scope: LoginScope };

export type LoginDeps = {
  verify: (credential: string) => Promise<GoogleIdentity>;
  isOperatorEmail: (email: string) => Promise<boolean>;
  isBusinessEmail: (email: string) => Promise<boolean>;
  ensureUser: (identity: GoogleIdentity, scope: LoginScope) => Promise<{ id: string }>;
  mintSession: (identity: GoogleIdentity, userId: string) => Promise<void>;
  audit?: (event: { scope: LoginScope; outcome: "granted" | "denied" | "invalid"; email?: string }) => void;
};

export async function completeGoogleLogin(
  input: { credential: unknown; scope: unknown; portal: Portal | null },
  deps: LoginDeps,
): Promise<LoginSuccess | LoginFailure> {
  const requested = input.scope;
  if (typeof input.credential !== "string" || !["operator", "company", "customer"].includes(String(requested)))
    return { ok: false, status: 400, code: "BAD_REQUEST" };
  const scope: LoginScope = input.portal ? PORTAL_SCOPE[input.portal] : (requested as LoginScope);
  // En un portal fijo, una pantalla de otro portal no se atiende (p. ej. el formulario de clientes contra el Worker de admin).
  if (input.portal && requested !== scope) return { ok: false, status: 403, code: "NOT_AUTHORIZED" };

  let identity: GoogleIdentity;
  try {
    identity = await deps.verify(input.credential);
  } catch {
    deps.audit?.({ scope, outcome: "invalid" });
    return { ok: false, status: 401, code: "INVALID_TOKEN" };
  }

  try {
    if (scope === "operator" && !(await deps.isOperatorEmail(identity.email))) return deny(deps, scope, identity.email);
    if (scope === "company" && !(await deps.isBusinessEmail(identity.email))) return deny(deps, scope, identity.email);
    const user = await deps.ensureUser(identity, scope);
    await deps.mintSession(identity, user.id);
    deps.audit?.({ scope, outcome: "granted", email: identity.email });
    return { ok: true, userId: user.id, email: identity.email, scope };
  } catch {
    return { ok: false, status: 500, code: "UNAVAILABLE" };
  }
}

function deny(deps: LoginDeps, scope: LoginScope, email: string): LoginFailure {
  deps.audit?.({ scope, outcome: "denied", email });
  // Misma respuesta para «no autorizado» en cualquier portal: no revela si el correo existe.
  return { ok: false, status: 403, code: "NOT_AUTHORIZED" };
}
