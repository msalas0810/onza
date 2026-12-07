import "server-only";
import { NextResponse } from "next/server";
import { serverDb } from "@/lib/supabase/server";
import { adminDb } from "@/lib/supabase/admin";
import { safeNext } from "@/lib/access-policy";
import { isAllowedRequestOrigin } from "@/lib/request-origin";
import { clientIpOf, requestIdOf } from "@/lib/platform/log";
import { passwordLogin } from "@/lib/auth/password-login";
import { ipHash } from "@/lib/auth/phone-server";
import { guestTicketSecret } from "@/lib/auth/guest-ticket";
import { claimGuestOrders } from "@/lib/auth/guest-claim";
import { claimWithGuestTicket } from "@/lib/auth/guest-claim-server";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "no-store" };

async function hash(text: string) {
  const data = new TextEncoder().encode(`onza-login:${guestTicketSecret()}:${text}`);
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", data)), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Entrar con correo o @usuario y contraseña (ver src/lib/auth/password-login.ts). Nunca registra el identificador ni la contraseña. */
export async function POST(request: Request) {
  if (!isAllowedRequestOrigin(request)) return NextResponse.json({ error: "NOT_AUTHORIZED" }, { status: 403, headers: noStore });
  const body = (await request.json().catch(() => null)) as { identifier?: unknown; password?: unknown; next?: unknown } | null;
  const ip = clientIpOf(request);
  try {
    const db = await serverDb();
    // Si había una sesión de invitado, sus pedidos pasan a la cuenta. Se lee ANTES de abrir la sesión nueva, que la reemplaza.
    const { data: before } = await db.auth.getUser();
    const guestId = before.user?.is_anonymous ? before.user.id : null;
    const ipKey = await ipHash(ip);
    const result = await passwordLogin(
      { identifier: body?.identifier, password: body?.password },
      {
        guard: async (identifier, kind) => {
          const { data, error } = await adminDb().rpc("password_login_guard", { p_identifier_hash: await hash(identifier), p_ip_hash: ipKey, p_kind: kind });
          if (error) throw new Error("CONNECTION_ERROR");
          return String(data);
        },
        emailForUsername: async (username) => {
          const { data, error } = await adminDb().rpc("login_email_for_username", { p_username: username });
          if (error) throw new Error("CONNECTION_ERROR");
          return typeof data === "string" && data ? data : null;
        },
        signIn: async (email, password) => {
          const { data, error } = await db.auth.signInWithPassword({ email, password });
          if (!error && data.user) return { userId: data.user.id };
          if (error && /not confirmed/i.test(error.message)) return { error: "unconfirmed" };
          if (error && (error.status ?? 0) >= 500) return { error: "unavailable" };
          return { error: "invalid" };
        },
      },
    );
    console.warn(JSON.stringify({ event: "password_login", at: new Date().toISOString(), requestId: requestIdOf(request), outcome: result.ok ? "granted" : result.code }));
    if (!result.ok) return NextResponse.json({ error: result.code, ...(result.email ? { email: result.email } : {}) }, { status: result.status, headers: noStore });
    if (guestId) await claimGuestOrders((name, args) => adminDb().rpc(name, args), guestId, { userId: result.userId, scope: "customer" });
    else await claimWithGuestTicket(result.userId);
    return NextResponse.json({ ok: true, redirect: safeNext(typeof body?.next === "string" ? body.next : null) }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: "CONNECTION_ERROR" }, { status: 503, headers: noStore });
  }
}
