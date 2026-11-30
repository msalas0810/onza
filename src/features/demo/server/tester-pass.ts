import "server-only";

/**
 * Acceso de testers al sandbox. El sandbox ofrece las cuatro cuentas con un clic, así que sin esta puerta cualquiera que conozca la
 * URL sería «administrador» y «Mega Admin» de los datos ficticios. La puerta se decide en el servidor:
 *  - el código vive solo como secreto del Worker (`SANDBOX_ACCESS_CODE`, mínimo 16 caracteres); si falta, el acceso demo NO abre;
 *  - quien lo teclea bien recibe una cookie httpOnly firmada (HMAC-SHA256 con el propio código) por 12 horas; cambiar el código la invalida;
 *  - la comparación es de tiempo constante y nada de esto existe fuera del sandbox (`demoEnabled`).
 */
export const TESTER_COOKIE = "onza-sandbox-pass";
export const TESTER_TTL_SECONDS = 12 * 60 * 60;
const MIN_CODE_LENGTH = 16;

export function testerCode(env: Record<string, string | undefined> = process.env): string | null {
  const code = (env.SANDBOX_ACCESS_CODE ?? "").trim();
  return code.length >= MIN_CODE_LENGTH ? code : null;
}

const encoder = new TextEncoder();
const b64url = (bytes: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function mac(code: string, message: string) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(code), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
}

/** Igualdad en tiempo constante entre dos textos de cualquier largo (se comparan sus HMAC, de largo fijo). */
async function sameText(a: string, b: string) {
  const [x, y] = await Promise.all([mac("onza-compare", a), mac("onza-compare", b)]);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0);
  return diff === 0;
}

export async function codeMatches(input: unknown, code: string) {
  return typeof input === "string" && input.length > 0 && input.length <= 200 && (await sameText(input.trim(), code));
}

export async function issuePass(code: string, now = Date.now()) {
  const expires = Math.floor(now / 1000) + TESTER_TTL_SECONDS;
  return `${expires}.${await mac(code, `${TESTER_COOKIE}.${expires}`)}`;
}

export async function passIsValid(cookieValue: string | undefined, code: string, now = Date.now()) {
  const [expires, signature, extra] = (cookieValue ?? "").split(".");
  const at = Number(expires);
  if (extra !== undefined || !signature || !Number.isInteger(at) || at <= Math.floor(now / 1000)) return false;
  return sameText(signature, await mac(code, `${TESTER_COOKIE}.${at}`));
}

export function cookieFrom(request: Request, name: string) {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const index = part.indexOf("=");
    if (index > 0 && part.slice(0, index).trim() === name) return decodeURIComponent(part.slice(index + 1).trim());
  }
  return undefined;
}

/** ¿La persona que pide esta página ya pasó la puerta de testers? (para mostrar las herramientas internas) */
export async function hasTesterPass() {
  const code = testerCode();
  if (!code) return false;
  const { cookies } = await import("next/headers");
  return passIsValid((await cookies()).get(TESTER_COOKIE)?.value, code);
}
