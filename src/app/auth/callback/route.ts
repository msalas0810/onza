import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { serverDb } from "@/lib/supabase/server";
import { safeNext } from "@/lib/access-policy";
import { claimWithGuestTicket } from "@/lib/auth/guest-claim-server";
export const dynamic = "force-dynamic";

const OTP_TYPES: EmailOtpType[] = ["signup", "recovery", "email", "email_change", "invite", "magiclink"];

/**
 * Vuelta desde el correo (confirmación, recuperación) y desde Apple. Dos formatos:
 * - `?code=` (PKCE): solo sirve en el mismo navegador que pidió el correo.
 * - `?token_hash=&type=`: sirve en cualquier dispositivo (plantillas de correo con {{ .TokenHash }}).
 * Si el enlace falla, el destino (`next`) no se pierde: vuelve a /acceso con él para entrar y seguir.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const next = safeNext(url.searchParams.get("next"));
  const db = await serverDb();
  let user: { id: string; is_anonymous?: boolean } | null = null;
  if (code) {
    const { data, error } = await db.auth.exchangeCodeForSession(code);
    if (!error) user = data.user;
  } else if (tokenHash && type && OTP_TYPES.includes(type)) {
    const { data, error } = await db.auth.verifyOtp({ token_hash: tokenHash, type });
    if (!error) user = data.user;
  }
  if (user) {
    // Quien confirmó su correo después de pedir como invitado conserva sus pedidos (comprobante firmado del navegador).
    if (!user.is_anonymous) await claimWithGuestTicket(user.id);
    return NextResponse.redirect(new URL(next, url.origin));
  }
  const back = new URL("/acceso", url.origin);
  back.searchParams.set("error", "enlace");
  if (next !== "/") back.searchParams.set("next", next);
  return NextResponse.redirect(back);
}
