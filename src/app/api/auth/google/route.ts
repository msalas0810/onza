import "server-only";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { serverDb } from "@/lib/supabase/server";
import { adminDb } from "@/lib/supabase/admin";
import { currentPortal } from "@/lib/portal";
import { safeNext } from "@/lib/access-policy";
import { isAllowedRequestOrigin } from "@/lib/request-origin";
import { verifyGoogleIdToken } from "@/lib/auth/google-id-token";
import { completeGoogleLogin, type LoginDeps } from "@/lib/auth/google-login";
import { claimGuestOrders } from "@/lib/auth/guest-claim";
import { GOOGLE_NONCE_COOKIE, googleClientId } from "@/lib/auth/google-config";
import { clientIpOf, requestIdOf } from "@/lib/platform/log";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "no-store" };
const fail = (status: number, error: string) => NextResponse.json({ error }, { status, headers: noStore });

const sessionIdOf = (accessToken: string): string | null => {
  try {
    const part = accessToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, "="))) as { session_id?: string };
    return typeof claims.session_id === "string" ? claims.session_id : null;
  } catch {
    return null;
  }
};

async function currentGuestId(): Promise<string | null> {
  try {
    const { data } = await (await serverDb()).auth.getUser();
    return data.user?.is_anonymous ? data.user.id : null;
  } catch {
    return null;
  }
}

/**
 * Canjea un ID token de Google por una sesión de Supabase del portal donde se pidió. Pasos: origen permitido, nonce propio
 * (cookie de un solo uso), verificación del token, política del portal, alta o vínculo de la cuenta y sesión registrada
 * (private.google_sessions): solo esas sesiones cuentan como «Google» para el operador, las empresas y el personal.
 */
export async function POST(request: Request) {
  if (!isAllowedRequestOrigin(request)) return fail(403, "NOT_AUTHORIZED");
  const clientId = googleClientId();
  if (!clientId) return fail(503, "GOOGLE_NOT_CONFIGURED");

  const store = await cookies();
  const nonce = store.get(GOOGLE_NONCE_COOKIE)?.value ?? "";
  store.delete({ name: GOOGLE_NONCE_COOKIE, path: "/api/auth/google" }); // un solo uso
  const body = (await request.json().catch(() => null)) as { credential?: unknown; scope?: unknown; next?: unknown } | null;
  const ids = { requestId: requestIdOf(request), ip: clientIpOf(request) };
  // Si el navegador tiene una sesión de invitado, sus pedidos pasan a la cuenta de Google (solo portal de clientes). Se lee ANTES de
  // crear la sesión nueva, que reemplaza a la anónima.
  const guestId = await currentGuestId();

  const deps: LoginDeps = {
    verify: (credential) => verifyGoogleIdToken(credential, { clientId, nonce }),
    isOperatorEmail: async (email) => {
      const { data } = await adminDb().rpc("platform_is_operator_email", { p_email: email });
      return data === true;
    },
    isBusinessEmail: async (email) => {
      const { data } = await adminDb().rpc("business_login_allowed", { p_email: email });
      return data === true;
    },
    ensureUser: async (identity) => {
      const admin = adminDb();
      const { data: existing } = await admin.rpc("auth_user_id_by_email", { p_email: identity.email });
      if (typeof existing === "string" && existing) {
        const { data } = await admin.auth.admin.getUserById(existing);
        // Una cuenta de correo sin confirmar pudo registrarla otra persona con SU contraseña: al vincularla con Google se
        // confirma y se reemplaza la contraseña por una aleatoria (defensa contra el secuestro previo de la cuenta).
        if (data.user && !data.user.email_confirmed_at) {
          const random = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
          const { error } = await admin.auth.admin.updateUserById(existing, { email_confirm: true, password: random });
          if (error) throw error;
        }
        return { id: existing };
      }
      const { data, error } = await admin.auth.admin.createUser({
        email: identity.email,
        email_confirm: true,
        user_metadata: { full_name: identity.name, avatar_url: identity.picture },
      });
      if (error || !data.user) throw error ?? new Error("CREATE_FAILED");
      return { id: data.user.id };
    },
    mintSession: async (identity, userId) => {
      const admin = adminDb();
      const { data: link, error } = await admin.auth.admin.generateLink({ type: "magiclink", email: identity.email });
      const hashed = link?.properties?.hashed_token;
      if (error || !hashed) throw error ?? new Error("LINK_FAILED");
      const db = await serverDb();
      const { data, error: verifyError } = await db.auth.verifyOtp({ token_hash: hashed, type: "magiclink" });
      const accessToken = data?.session?.access_token;
      const sessionId = accessToken ? sessionIdOf(accessToken) : null;
      if (verifyError || !accessToken || !sessionId || data.user?.id !== userId) throw verifyError ?? new Error("SESSION_FAILED");
      const { error: registerError } = await admin.rpc("register_google_session", { p_session: sessionId, p_user: userId, p_sub: identity.sub });
      if (registerError) {
        await db.auth.signOut();
        throw registerError;
      }
    },
    // Nunca el correo, el token ni las cookies: solo portal, resultado, IP y petición.
    audit: ({ scope, outcome }) =>
      console.warn(JSON.stringify({ event: "google_login", level: outcome === "granted" ? "info" : "warn", at: new Date().toISOString(), ...ids, scope, outcome })),
  };

  const result = await completeGoogleLogin({ credential: body?.credential, scope: body?.scope, portal: currentPortal() }, deps);
  if (!result.ok) return fail(result.status, result.code);
  await claimGuestOrders((name, args) => adminDb().rpc(name, args), guestId, result);
  return NextResponse.json({ ok: true, redirect: safeNext(typeof body?.next === "string" ? body.next : null) }, { headers: noStore });
}
