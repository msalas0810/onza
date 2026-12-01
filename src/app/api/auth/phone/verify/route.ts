import { NextResponse } from "next/server";
import { isAllowedRequestOrigin } from "@/lib/request-origin";
import { clientIpOf } from "@/lib/platform/log";
import { requestUser } from "@/lib/supabase/request-user";
import { safeNext } from "@/lib/access-policy";
import { normalizePhone } from "@/lib/auth/phone";
import { otpGuard, phoneLoginEnabled } from "@/lib/auth/phone-server";
import { claimWithGuestTicket } from "@/lib/auth/guest-claim-server";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
const fail = (status: number, error: string) => NextResponse.json({ error }, { status, headers });

/** Verifica el código y crea la sesión. Cada código fallido cuenta: tras 5 en 10 minutos el número queda bloqueado. */
export async function POST(request: Request) {
  if (!phoneLoginEnabled()) return fail(404, "NOT_FOUND");
  if (!isAllowedRequestOrigin(request)) return fail(403, "NOT_AUTHORIZED");
  const body = (await request.json().catch(() => null)) as { country?: unknown; phone?: unknown; code?: unknown; next?: unknown } | null;
  const phone = normalizePhone(String(body?.country ?? "+506"), String(body?.phone ?? ""));
  const code = String(body?.code ?? "").replace(/\D/g, "");
  if (!phone) return fail(422, "INVALID_PHONE");
  if (!/^\d{6}$/.test(code)) return fail(422, "INVALID_CODE");
  try {
    const ip = clientIpOf(request);
    if ((await otpGuard(phone, ip, "verify_check")) !== "OK") return fail(429, "TOO_MANY_ATTEMPTS");
    const { db } = await requestUser();
    const { data, error } = await db.auth.verifyOtp({ phone, token: code, type: "sms" });
    if (error || !data.user) {
      await otpGuard(phone, ip, "verify_fail");
      return fail(401, /expired/i.test(error?.message ?? "") ? "CODE_EXPIRED" : "INVALID_CODE");
    }
    await claimWithGuestTicket(data.user.id);
    return NextResponse.json({ ok: true, redirect: safeNext(typeof body?.next === "string" ? body.next : null) }, { headers });
  } catch {
    return fail(503, "CONNECTION_ERROR");
  }
}
