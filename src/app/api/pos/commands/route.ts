import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { readJson } from "@/lib/audit-log";
import { companySession } from "@/lib/platform/session";
import { noStore, rejectForeignOrigin } from "@/features/platform/http";
import { posCommandSchema } from "@/features/pos/schemas";
import { posCode, posMessage } from "@/features/pos/messages";
import { runPosCommand } from "@/features/pos/server/pos-service";

export const dynamic = "force-dynamic";

const STATUS: Record<string, number> = {
  NOT_FOUND: 404, PRODUCT_NOT_FOUND: 404, SESSION_REQUIRED: 401, NOT_AUTHORIZED: 403, APPROVER_NOT_AUTHORIZED: 403,
  INVALID_INPUT: 422, CARD_DATA_FORBIDDEN: 422, REFERENCE_REQUIRED: 422, APPROVAL_REQUIRED: 428, APPROVAL_INVALID: 401,
  PIN_LOCKED: 423, RATE_LIMITED: 429, CONNECTION_ERROR: 503, UNKNOWN_ERROR: 500,
};

/** Caja: un comando por solicitud, con la sesión del equipo. Solo desde el mismo origen. */
export async function POST(request: Request) {
  const denied = rejectForeignOrigin(request);
  if (denied) return denied;
  try {
    const { db, meta } = await companySession(request);
    const cmd = posCommandSchema.parse(await readJson(request, 40_000));
    const result = await runPosCommand(db, cmd, meta);
    return NextResponse.json({ ok: true, result }, { headers: noStore });
  } catch (error) {
    const code = error instanceof ZodError || error instanceof SyntaxError ? "INVALID_INPUT" : posCode(error instanceof Error ? error.message : String(error));
    if (code === "UNKNOWN_ERROR") console.error(JSON.stringify({ level: "error", scope: "pos", message: error instanceof Error ? error.message.slice(0, 300) : "unknown" }));
    return NextResponse.json({ ok: false, error: code, message: posMessage(code) }, { status: STATUS[code] ?? 409, headers: noStore });
  }
}
