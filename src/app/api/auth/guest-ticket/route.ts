import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { isAllowedRequestOrigin } from "@/lib/request-origin";
import { requestUser } from "@/lib/supabase/request-user";
import { GUEST_TICKET_COOKIE, GUEST_TICKET_TTL_SECONDS, guestTicketSecret, issueGuestTicket } from "@/lib/auth/guest-ticket";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

/** Emite el comprobante de invitado si la sesión vigente es anónima (antes de entrar con correo, teléfono o Google). */
export async function POST(request: Request) {
  if (!isAllowedRequestOrigin(request)) return NextResponse.json({ error: "NOT_AUTHORIZED" }, { status: 403, headers });
  const secret = guestTicketSecret();
  const { user } = await requestUser();
  if (!secret || !user?.is_anonymous) return new NextResponse(null, { status: 204, headers });
  (await cookies()).set(GUEST_TICKET_COOKIE, await issueGuestTicket(user.id, secret), {
    path: "/", httpOnly: true, secure: true, sameSite: "lax", maxAge: GUEST_TICKET_TTL_SECONDS,
  });
  return new NextResponse(null, { status: 204, headers });
}
