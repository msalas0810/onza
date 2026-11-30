import { NextResponse } from "next/server";
import { serverDb } from "@/lib/supabase/server";
import { safeNext } from "@/lib/access-policy";
import { claimWithGuestTicket } from "@/lib/auth/guest-claim-server";
export const dynamic = "force-dynamic";
/** Email confirmation, password recovery and Google return here with a one-time code. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"));
  if (code) {
    const db = await serverDb();
    const { data, error } = await db.auth.exchangeCodeForSession(code);
    if (!error) {
      // Quien confirmó su correo después de pedir como invitado conserva sus pedidos (comprobante firmado del navegador).
      if (data.user && !data.user.is_anonymous) await claimWithGuestTicket(data.user.id);
      return NextResponse.redirect(new URL(next, url.origin));
    }
  }
  return NextResponse.redirect(new URL("/acceso?error=enlace", url.origin));
}
