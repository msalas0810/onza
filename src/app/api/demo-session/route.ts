import { NextResponse } from "next/server";
import { z } from "zod";
import { isAllowedRequestOrigin } from "@/lib/request-origin";
import { serverDb } from "@/lib/supabase/server";
import {
  demoCredentials,
  demoEnabled,
  type DemoRole,
} from "@/features/demo/server/demo-accounts";
import { DEMO_ROLE_COOKIE } from "@/features/demo/roles";
import { TESTER_COOKIE, TESTER_TTL_SECONDS, codeMatches, cookieFrom, issuePass, passIsValid, testerCode } from "@/features/demo/server/tester-pass";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
const Body = z.object({ role: z.enum(["customer", "bartender", "admin", "mega"]), code: z.string().max(200).optional() });

/** A dónde va cada rol al entrar. Lo decide el servidor con la sesión recién creada; el navegador no elige. */
async function destination(
  db: Awaited<ReturnType<typeof serverDb>>,
  role: DemoRole,
): Promise<string> {
  if (role === "customer") return "/";
  if (role === "mega") return "/admin";
  if (role === "admin") return "/panel";
  const { data } = await db.from("memberships").select("venue_id,role");
  const mine = (data ?? []).filter((row) => row.role !== "onza");
  // Con varios locales la persona elige: ir al primero que devuelva la base podía abrir la barra equivocada.
  const [only, ...rest] = mine;
  return only && !rest.length ? `/staff/${only.venue_id}` : "/equipo/locales";
}

/**
 * Inicia sesión con una cuenta demo leyendo sus credenciales del servidor. Existe solo en el sandbox o en local (ver
 * `demoLoginAllowed`): en los portales reales responde 404 aunque se active el indicador por error. Cambiar de rol es volver a
 * llamar con otro `role`: la sesión anterior se reemplaza.
 */
export async function POST(request: Request) {
  if (!demoEnabled())
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404, headers });
  if (!isAllowedRequestOrigin(request))
    return NextResponse.json(
      { error: "FORBIDDEN_ORIGIN" },
      { status: 403, headers },
    );
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json(
      { error: "INVALID_INPUT" },
      { status: 422, headers },
    );
  const { role, code } = parsed.data;
  // Puerta de testers: sin código configurado el sandbox no abre; con él, solo entra quien tiene la cookie firmada o el código.
  const secret = testerCode();
  if (!secret)
    return NextResponse.json({ error: "TESTER_ACCESS_NOT_CONFIGURED" }, { status: 503, headers });
  const hasPass = await passIsValid(cookieFrom(request, TESTER_COOKIE), secret);
  if (!hasPass && !(await codeMatches(code, secret)))
    return NextResponse.json(
      { error: code ? "TESTER_CODE_INVALID" : "TESTER_CODE_REQUIRED" },
      { status: 401, headers },
    );
  const credentials = demoCredentials(role);
  if (!credentials)
    return NextResponse.json(
      { error: "DEMO_NOT_CONFIGURED" },
      { status: 503, headers },
    );
  const db = await serverDb();
  const { error } = await db.auth.signInWithPassword(credentials);
  if (error)
    return NextResponse.json(
      { error: error.status && error.status >= 500 ? "CONNECTION_ERROR" : "DEMO_LOGIN_FAILED" },
      { status: error.status && error.status >= 500 ? 503 : 401, headers },
    );
  const response = NextResponse.json({ ok: true, role, next: await destination(db, role) }, { headers });
  // Un sandbox publicado va por https. El demo local abierto a la red va por http, donde el navegador descarta cookies `secure`.
  const secure = !process.env.APP_ORIGIN?.startsWith("http://");
  // Solo para rotular el selector de roles: no concede nada y el servidor nunca la lee.
  if (!hasPass)
    response.cookies.set(TESTER_COOKIE, await issuePass(secret), { path: "/", httpOnly: true, sameSite: "lax", secure, maxAge: TESTER_TTL_SECONDS });
  response.cookies.set(DEMO_ROLE_COOKIE, role, { path: "/", sameSite: "lax", secure, maxAge: 60 * 60 * 12 });
  return response;
}
