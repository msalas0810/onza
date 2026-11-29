import { NextResponse } from "next/server";
import { z } from "zod";
import { readJson } from "@/lib/audit-log";
import { serverDb } from "@/lib/supabase/server";
import { failure, noStore, rejectForeignOrigin } from "@/features/game/server/http";

export const dynamic = "force-dynamic";
const uuid = z.string().uuid();
const unwrap = <T,>(r: { data: unknown; error: { message: string } | null }) => {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
};

/**
 * Recompensas del cliente: vista previa del canje de puntos en un local (saldo, tope y valor del punto) y estado de sus referidos.
 * La base valida la sesión de una cuenta personal en cada función; esta ruta no decide nada por su cuenta.
 */
export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const db = await serverDb();
    if (params.get("referral")) return NextResponse.json({ ok: true, result: unwrap(await db.rpc("referral_my")) }, { headers: noStore });
    const venue = uuid.parse(params.get("venue"));
    const total = z.coerce.number().int().min(1).max(1_000_000_000).parse(params.get("total"));
    return NextResponse.json({ ok: true, result: unwrap(await db.rpc("loyalty_redeem_preview", { p_venue: venue, p_total_minor: total })) }, { headers: noStore });
  } catch (error) {
    return failure(error);
  }
}

/** Aplicar el código de invitación de otra persona (una sola vez y solo antes del primer pedido entregado). */
export async function POST(request: Request) {
  const denied = rejectForeignOrigin(request);
  if (denied) return denied;
  try {
    const body = z.object({ action: z.literal("referral_apply"), code: z.string().min(4).max(20) }).parse(await readJson(request, 500));
    const db = await serverDb();
    return NextResponse.json({ ok: true, result: unwrap(await db.rpc("referral_apply", { p_code: body.code })) }, { headers: noStore });
  } catch (error) {
    return failure(error);
  }
}
