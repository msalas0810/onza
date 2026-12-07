/**
 * Ingreso con contraseña del portal de clientes: «correo o @usuario» + contraseña. Lógica pura con dependencias inyectadas
 * (la ruta /api/auth/password pone Supabase). Reglas:
 * - Un @usuario se resuelve a su correo SOLO en el servidor y solo para cuentas personales (login_email_for_username, 060).
 * - Usuario inexistente y contraseña errónea dan el MISMO error: nadie puede averiguar qué @usuario o correo existen.
 * - Cada fallo cuenta: con demasiados del mismo identificador o de la misma IP, se frena antes de preguntarle a Auth.
 * - Nunca crea cuentas: crear es otro formulario.
 */
export type PasswordLoginInput = { identifier: unknown; password: unknown };
export type PasswordLoginDeps = {
  /** 'OK' o 'TOO_MANY_ATTEMPTS'. `kind: 'fail'` solo registra. */
  guard: (identifier: string, kind: "check" | "fail") => Promise<string>;
  emailForUsername: (username: string) => Promise<string | null>;
  /** Abre la sesión (cookies). Devuelve el id de la cuenta o el motivo del rechazo. */
  signIn: (email: string, password: string) => Promise<{ userId: string } | { error: "invalid" | "unconfirmed" | "unavailable" }>;
};
export type PasswordLoginResult =
  | { ok: true; userId: string }
  | { ok: false; status: number; code: "INVALID_INPUT" | "INVALID_CREDENTIALS" | "TOO_MANY_ATTEMPTS" | "EMAIL_NOT_CONFIRMED" | "CONNECTION_ERROR"; email?: string };

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const USERNAME = /^[a-z0-9_.]{3,20}$/;

/** «  @Ana.Rojas » → { kind: 'username', value: 'ana.rojas' }; un correo se normaliza a minúsculas. */
export function parseIdentifier(raw: unknown): { kind: "email" | "username"; value: string } | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim().toLowerCase();
  if (value.includes("@") && !value.startsWith("@")) return EMAIL.test(value) && value.length <= 254 ? { kind: "email", value } : null;
  const name = value.replace(/^@/, "");
  return USERNAME.test(name) ? { kind: "username", value: name } : null;
}

export async function passwordLogin(input: PasswordLoginInput, deps: PasswordLoginDeps): Promise<PasswordLoginResult> {
  const id = parseIdentifier(input.identifier);
  const password = typeof input.password === "string" ? input.password : "";
  if (!id || password.length < 8 || password.length > 200) return { ok: false, status: 422, code: "INVALID_INPUT" };
  const key = `${id.kind}:${id.value}`;
  if ((await deps.guard(key, "check")) !== "OK") return { ok: false, status: 429, code: "TOO_MANY_ATTEMPTS" };
  const email = id.kind === "email" ? id.value : await deps.emailForUsername(id.value);
  const outcome = email ? await deps.signIn(email, password) : ({ error: "invalid" } as const);
  if ("userId" in outcome) return { ok: true, userId: outcome.userId };
  if (outcome.error === "unavailable") return { ok: false, status: 503, code: "CONNECTION_ERROR" };
  // Auth solo dice «sin confirmar» con la contraseña correcta. Con @usuario no se devuelve el correo: no se revela más de lo escrito.
  if (outcome.error === "unconfirmed")
    return { ok: false, status: 403, code: "EMAIL_NOT_CONFIRMED", ...(id.kind === "email" ? { email: id.value } : {}) };
  await deps.guard(key, "fail");
  return { ok: false, status: 401, code: "INVALID_CREDENTIALS" };
}
