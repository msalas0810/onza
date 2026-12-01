import { NextResponse } from "next/server";
import { isAllowedRequestOrigin } from "@/lib/request-origin";
import { clientIpOf } from "@/lib/platform/log";
import { requestUser } from "@/lib/supabase/request-user";
import { maskPhone, normalizePhone } from "@/lib/auth/phone";
import { otpGuard, phoneLoginEnabled, rememberGuest } from "@/lib/auth/phone-server";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
const fail = (status: number, error: string) => NextResponse.json({ error }, { status, headers });

/** Pide un código por SMS. Límites por número e IP (base) antes de llamar al proveedor; Supabase añade los suyos. */
export async function POST(request: Request) {
  if (!phoneLoginEnabled()) return fail(404, "NOT_FOUND");
  if (!isAllowedRequestOrigin(request)) return fail(403, "NOT_AUTHORIZED");
  const body = (await request.json().catch(() => null)) as { country?: unknown; phone?: unknown } | null;
  const phone = normalizePhone(String(body?.country ?? "+506"), String(body?.phone ?? ""));
  if (!phone) return fail(422, "INVALID_PHONE");
  try {
    const verdict = await otpGuard(phone, clientIpOf(request), "send");
    if (verdict !== "OK") return fail(429, verdict);
    const { db, user } = await requestUser();
    await rememberGuest(user);
    const { error } = await db.auth.signInWithOtp({ phone, options: { channel: "sms" } });
    if (error) {
      const text = `${error.code ?? ""} ${error.message}`.toLowerCase();
      if (text.includes("provider") || text.includes("disabled") || text.includes("unsupported")) return fail(503, "PHONE_UNAVAILABLE");
      if (error.status === 429 || text.includes("rate")) return fail(429, "RATE_LIMITED");
      return fail(502, "SMS_FAILED");
    }
    return NextResponse.json({ ok: true, phone: maskPhone(phone), resendIn: 60 }, { headers });
  } catch {
    return fail(503, "CONNECTION_ERROR");
  }
}
