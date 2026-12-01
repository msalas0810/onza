import { NextResponse } from "next/server";
import { isAllowedRequestOrigin } from "@/lib/request-origin";
import { requestUser } from "@/lib/supabase/request-user";
import { claimWithGuestTicket } from "@/lib/auth/guest-claim-server";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

/** Después de entrar: traslada los pedidos del comprobante de invitado a la cuenta identificada de esta sesión. */
export async function POST(request: Request) {
  if (!isAllowedRequestOrigin(request)) return NextResponse.json({ error: "NOT_AUTHORIZED" }, { status: 403, headers });
  const { user } = await requestUser();
  if (!user || user.is_anonymous) return NextResponse.json({ error: "SESSION_REQUIRED" }, { status: 401, headers });
  return NextResponse.json({ moved: await claimWithGuestTicket(user.id) }, { headers });
}
