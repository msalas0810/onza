/**
 * Comprobante de invitado. Antes de entrar con correo, teléfono o Google, el servidor —que ve la sesión anónima vigente— entrega
 * una cookie httpOnly firmada con el id del invitado. Después del inicio de sesión (aunque haya pasado por un correo de
 * confirmación) el servidor la verifica y traslada los pedidos con `claim_guest_orders`. Sin ella no se traslada nada: el id del
 * invitado nunca lo elige el navegador. Firma HMAC-SHA256 con un secreto del servidor; caduca en 24 h.
 */
export const GUEST_TICKET_COOKIE = "onza-guest-ticket";
export const GUEST_TICKET_TTL_SECONDS = 24 * 60 * 60;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const enc = new TextEncoder();
const b64url = (bytes: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function sign(secret: string, message: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(`onza-guest-ticket:${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(message)));
}
async function same(a: string, b: string, secret: string) {
  const [x, y] = await Promise.all([sign(secret, `cmp:${a}`), sign(secret, `cmp:${b}`)]);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0);
  return diff === 0;
}

export async function issueGuestTicket(guestId: string, secret: string, now = Date.now()) {
  if (!UUID.test(guestId) || !secret) throw new Error("INVALID_INPUT");
  const expires = Math.floor(now / 1000) + GUEST_TICKET_TTL_SECONDS;
  return `${guestId}.${expires}.${await sign(secret, `${guestId}.${expires}`)}`;
}

/** Devuelve el id del invitado si el comprobante es auténtico y vigente; si no, null. */
export async function readGuestTicket(value: string | undefined, secret: string, now = Date.now()) {
  if (!value || !secret) return null;
  const [guestId, expires, signature, extra] = value.split(".");
  const at = Number(expires);
  if (extra !== undefined || !UUID.test(guestId ?? "") || !signature || !Number.isInteger(at) || at <= Math.floor(now / 1000)) return null;
  return (await same(signature, await sign(secret, `${guestId}.${at}`), secret)) ? guestId : null;
}

/** Secreto del servidor para firmar (nunca NEXT_PUBLIC_*). */
export function guestTicketSecret(env: Record<string, string | undefined> = process.env) {
  return env.PICKUP_TOKEN_ENCRYPTION_KEY ?? "";
}
