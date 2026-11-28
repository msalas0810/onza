/**
 * Verificación de un ID token de Google (Sign in with Google / Google Identity Services) en el servidor.
 * Comprueba: firma RS256 con las claves públicas de Google, emisor, audiencia (nuestro client ID), vigencia, nonce propio
 * y correo verificado. No confía en nada que venga del navegador salvo el token, que solo vale si la firma de Google coincide.
 */
export type GoogleIdentity = { sub: string; email: string; name: string; picture: string };
export type Jwk = JsonWebKey & { kid?: string };
export class GoogleTokenError extends Error {
  constructor(readonly code: "MALFORMED" | "SIGNATURE" | "CLAIMS" | "NONCE" | "UNVERIFIED_EMAIL" | "KEYS") {
    super(code);
  }
}

export const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);
const CLOCK_SKEW_SECONDS = 60;

let cache: { keys: Jwk[]; until: number } | null = null;

async function googleKeys(fetcher: typeof fetch = fetch, now = Date.now()): Promise<Jwk[]> {
  if (cache && cache.until > now) return cache.keys;
  const res = await fetcher(GOOGLE_JWKS_URL, { headers: { accept: "application/json" } });
  if (!res.ok) throw new GoogleTokenError("KEYS");
  const body = (await res.json()) as { keys?: Jwk[] };
  if (!Array.isArray(body.keys) || !body.keys.length) throw new GoogleTokenError("KEYS");
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get("cache-control") ?? "")?.[1] ?? 3600);
  cache = { keys: body.keys, until: now + Math.min(Math.max(maxAge, 60), 24 * 3600) * 1000 };
  return body.keys;
}

const decodePart = (part: string): Uint8Array => {
  const b64 = part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=");
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
};
const parseJson = <T>(part: string): T => {
  try {
    return JSON.parse(new TextDecoder().decode(decodePart(part))) as T;
  } catch {
    throw new GoogleTokenError("MALFORMED");
  }
};

export type VerifyOptions = {
  clientId: string;
  /** Nonce emitido por el servidor para este intento (cookie httpOnly). Obligatorio. */
  nonce: string;
  /** Solo para pruebas: claves y reloj inyectados. */
  keys?: Jwk[];
  now?: number;
};

export async function verifyGoogleIdToken(token: string, options: VerifyOptions): Promise<GoogleIdentity> {
  const { clientId, nonce } = options;
  if (!clientId || !nonce) throw new GoogleTokenError("CLAIMS");
  const parts = typeof token === "string" ? token.split(".") : [];
  if (parts.length !== 3 || token.length > 6000) throw new GoogleTokenError("MALFORMED");
  const header = parseJson<{ alg?: string; kid?: string }>(parts[0]);
  const claims = parseJson<Record<string, unknown>>(parts[1]);
  if (header.alg !== "RS256" || !header.kid) throw new GoogleTokenError("MALFORMED");

  const keys = options.keys ?? (await googleKeys(fetch, options.now ?? Date.now()));
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    cache = null; // clave rotada: la próxima vez se vuelve a pedir
    throw new GoogleTokenError("SIGNATURE");
  }
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    decodePart(parts[2]) as BufferSource,
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
  );
  if (!valid) throw new GoogleTokenError("SIGNATURE");

  const nowSeconds = Math.floor((options.now ?? Date.now()) / 1000);
  const { iss, aud, exp, iat, sub, email, name, picture } = claims as Record<string, unknown>;
  if (typeof iss !== "string" || !ISSUERS.has(iss)) throw new GoogleTokenError("CLAIMS");
  if (aud !== clientId) throw new GoogleTokenError("CLAIMS");
  if (typeof exp !== "number" || exp <= nowSeconds - CLOCK_SKEW_SECONDS) throw new GoogleTokenError("CLAIMS");
  if (typeof iat === "number" && iat > nowSeconds + CLOCK_SKEW_SECONDS) throw new GoogleTokenError("CLAIMS");
  if (typeof sub !== "string" || !sub) throw new GoogleTokenError("CLAIMS");
  if (claims.nonce !== nonce) throw new GoogleTokenError("NONCE");
  const verified = claims.email_verified === true || claims.email_verified === "true";
  if (typeof email !== "string" || !email.includes("@") || !verified) throw new GoogleTokenError("UNVERIFIED_EMAIL");
  return {
    sub,
    email: email.toLowerCase().trim(),
    name: typeof name === "string" ? name.slice(0, 120) : "",
    picture: typeof picture === "string" && picture.startsWith("https://") ? picture.slice(0, 500) : "",
  };
}
