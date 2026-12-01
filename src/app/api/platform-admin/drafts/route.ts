import { NextResponse } from "next/server";
import { readJson } from "@/lib/audit-log";
import { guardPlatformRequest } from "@/lib/platform/guard";
import { draftKeySchema, draftSchema } from "@/features/platform/schemas";
import { noStore, platformFailure, rejectForeignOrigin } from "@/features/platform/http";

export const dynamic = "force-dynamic";

/**
 * Borradores con autoguardado del operador. No cambian la plataforma (solo guardan el formulario a medio llenar), así que no exigen
 * segundo factor; sí exigen el operador verificado y, al escribir, el mismo origen.
 */
export async function GET(request: Request) {
  const guard = await guardPlatformRequest(request, { sensitive: false });
  if (!guard.ok) return guard.response;
  try {
    const key = new URL(request.url).searchParams.get("key");
    const { data, error } = key
      ? await guard.ctx.db.rpc("platform_draft_get", { p_key: draftKeySchema.parse(key) })
      : await guard.ctx.db.rpc("platform_draft_list");
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true, data }, { headers: noStore });
  } catch (error) {
    return platformFailure(error);
  }
}

export async function PUT(request: Request) {
  const guard = await guardPlatformRequest(request, { sensitive: false });
  if (!guard.ok) return guard.response;
  const denied = rejectForeignOrigin(request);
  if (denied) return denied;
  try {
    const draft = draftSchema.parse(await readJson(request, 70_000));
    const { data, error } = await guard.ctx.db.rpc("platform_draft_save", { input: draft });
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true, data }, { headers: noStore });
  } catch (error) {
    return platformFailure(error);
  }
}

export async function DELETE(request: Request) {
  const guard = await guardPlatformRequest(request, { sensitive: false });
  if (!guard.ok) return guard.response;
  const denied = rejectForeignOrigin(request);
  if (denied) return denied;
  try {
    const key = draftKeySchema.parse(new URL(request.url).searchParams.get("key"));
    const { data, error } = await guard.ctx.db.rpc("platform_draft_delete", { p_key: key });
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true, data }, { headers: noStore });
  } catch (error) {
    return platformFailure(error);
  }
}
