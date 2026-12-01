import "server-only";
import { cookies } from "next/headers";
import { currentPortal } from "@/lib/portal";
import { adminDb } from "@/lib/supabase/admin";
import { GUEST_TICKET_COOKIE, GUEST_TICKET_TTL_SECONDS, guestTicketSecret, issueGuestTicket } from "./guest-ticket";

/** El acceso por SMS existe solo en el portal de clientes y cuando hay proveedor configurado (`PHONE_LOGIN=true`). */
export function phoneLoginEnabled(env: Record<string, string | undefined> = process.env) {
  const portal = currentPortal(env);
  return env.PHONE_LOGIN === "true" && (portal === null || portal === "clientes");
}

/** La IP se guarda solo como hash con un secreto del servidor. */
export async function ipHash(ip: string) {
  const data = new TextEncoder().encode(`onza-otp:${guestTicketSecret()}:${ip || "sin-ip"}`);
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", data)), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function otpGuard(phone: string, ip: string, kind: "send" | "verify_check" | "verify_fail") {
  const { data, error } = await adminDb().rpc("otp_guard", { p_phone: phone, p_ip_hash: await ipHash(ip), p_kind: kind });
  if (error) throw new Error("CONNECTION_ERROR");
  return String(data);
}

/** Si quien pide el código es un invitado, su id queda firmado para trasladar sus pedidos al verificar. */
export async function rememberGuest(user: { id: string; is_anonymous?: boolean } | null) {
  const secret = guestTicketSecret();
  if (!user?.is_anonymous || !secret) return;
  (await cookies()).set(GUEST_TICKET_COOKIE, await issueGuestTicket(user.id, secret), {
    path: "/", httpOnly: true, secure: true, sameSite: "lax", maxAge: GUEST_TICKET_TTL_SECONDS,
  });
}
