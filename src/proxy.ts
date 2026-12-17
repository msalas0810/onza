import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isConfigured, supabaseConfig } from "@/lib/supabase/config";
import { classifyRoute, isRouteInventoried } from "@/lib/platform/route-inventory";
import { currentPortal, portalServes, PORTAL_HOME } from "@/lib/portal";
import { demoLoginAllowed } from "@/features/demo/roles";
import { platformPageDecision } from "@/lib/platform/proxy-gate";
import { clientIpOf, requestIdOf } from "@/lib/platform/log";
import { notFoundResponse } from "@/lib/platform/not-found-response";
import { isSocialPath, socialEnabled } from "@/lib/social-flag";
import {
  accountsRequired,
  decideAccess,
  guestOrdersAllowed,
  type Account,
} from "@/lib/access-policy";
const PASS_THROUGH = /^\/(api|auth)(\/|$)/;
const STAFF_AREA = /^\/(staff|admin|onza)(\/|$)|^\/equipo\/locales$/;
export async function proxy(request: NextRequest) {
  // Denegar por defecto: una ruta que no está en el inventario (src/lib/platform/route-inventory.ts) no existe para nadie.
  if (!isRouteInventoried(request.nextUrl.pathname))
    return notFoundResponse(request);
  // Herramientas de prueba: fuera del sandbox no existen (404 real; una página que llama a notFound() ya transmitida respondería 200).
  if (request.nextUrl.pathname === "/interno" && !demoLoginAllowed())
    return notFoundResponse(request);
  // Catálogo interno de componentes: fuera de un despliegue que lo active no existe (404 real, no la página de «no encontrado» con 200).
  if (
    request.nextUrl.pathname === "/design-system" &&
    process.env.NODE_ENV === "production" &&
    process.env.ENABLE_DESIGN_SYSTEM !== "true"
  )
    return notFoundResponse(request);
  // Lo social vive en desarrollo (`dev`): en el servicio de barra su API no existe y un enlace viejo a una página lleva a Explorar.
  if (!socialEnabled() && isSocialPath(request.nextUrl.pathname))
    return request.nextUrl.pathname.startsWith("/api/")
      ? notFoundResponse(request)
      : NextResponse.redirect(new URL("/", request.url));
  // Portal del despliegue (ONZA_PORTAL): lo que no es de este portal no existe aquí. La raíz lleva al inicio del portal.
  const portal = currentPortal();
  if (portal && request.nextUrl.pathname === "/" && PORTAL_HOME[portal] !== "/")
    return NextResponse.redirect(new URL(PORTAL_HOME[portal], request.url));
  if (!portalServes(portal, request.nextUrl.pathname))
    return notFoundResponse(request);
  let response = NextResponse.next({ request });
  if (!isConfigured()) return response;
  const { url, key } = supabaseConfig();
  const db = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (values) => {
        values.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        values.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });
  const { pathname } = request.nextUrl;
  const { data, error: authError } = await db.auth.getUser();
  // Un fallo transitorio de Auth no es «sin sesión»: no se redirige al acceso ni se adivina la cuenta. Se pide reintentar.
  if (authError && transientFailure(authError) && !PASS_THROUGH.test(pathname))
    return retryResponse(request);
  // Páginas del panel de plataforma y de economía (/onza): desde 048 ambas son solo del operador único. La decisión se toma ACÁ
  // para que quien no es el operador reciba un 404 real.
  const rule = classifyRoute(pathname);
  if ((rule?.gate === "operator" || rule?.gate === "legacy-onza") && !pathname.startsWith("/api/")) {
    const decision = await platformPageDecision(db, data.user, authError, {
      requestId: requestIdOf(request),
      ip: clientIpOf(request),
      path: pathname,
    });
    if (decision.action === "redirect") return redirect(request, response, decision.to);
    if (decision.action === "notfound")
      return notFoundResponse(request);
    return response;
  }
  if (pathname === "/login")
    return redirect(request, response, "/equipo/acceso");
  if (!accountsRequired() || PASS_THROUGH.test(pathname)) {
    // Aun sin cuentas obligatorias, una clave temporal pendiente no puede operar el área del equipo.
    if (
      !PASS_THROUGH.test(pathname) &&
      STAFF_AREA.test(pathname) &&
      data.user &&
      !data.user.is_anonymous
    ) {
      const { data: result } = await db.rpc("current_account");
      const value = result as Partial<Account> | null;
      if (value?.kind === "staff" && value.mustChangePassword)
        return redirect(request, response, "/equipo/clave");
    }
    return response;
  }
  let account: Account = { kind: "none", onboarded: false };
  if (data.user) {
    // The account kind is decided in the database (membership), never by the browser.
    const { data: result, error: accountError } =
      await db.rpc("current_account");
    // Si la base no responde NO se asume «cliente»: una cuenta del equipo terminaría en «cuenta personal sin acceso».
    if (accountError && !PASS_THROUGH.test(pathname))
      return retryResponse(request);
    const value = result as Partial<Account> | null;
    account = {
      kind: value?.kind ?? (data.user.is_anonymous ? "guest" : "customer"),
      onboarded: value?.onboarded === true,
      mustChangePassword: value?.mustChangePassword === true,
    };
  }
  const target = decideAccess(pathname, account, request.nextUrl.search, guestOrdersAllowed());
  return target ? redirect(request, response, target) : response;
}
function transientFailure(error: { name?: string; status?: number }) {
  return (
    error.name === "AuthRetryableFetchError" ||
    (typeof error.status === "number" && error.status >= 500)
  );
}
/** Página mínima de reintento: 503 sin caché, con la ruta actual para volver a intentar. */
function retryResponse(request: NextRequest) {
  const here = request.nextUrl.pathname.replace(/[^A-Za-z0-9/_\-.%]/g, "");
  return new NextResponse(
    `<!doctype html><html lang="es-CR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Onza · Reintentá</title><body style="font-family:system-ui;margin:0;display:grid;min-height:100vh;place-items:center;background:#111;color:#f4f1ea"><main style="max-width:360px;padding:24px"><h1 style="font-size:1.25rem">No pudimos verificar tu sesión</h1><p>Es un problema temporal de conexión. Tu sesión y tus pedidos siguen guardados.</p><a href="${here}" style="color:inherit">Reintentar</a></main></body></html>`,
    {
      status: 503,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "retry-after": "3",
      },
    },
  );
}
function redirect(request: NextRequest, current: NextResponse, target: string) {
  const next = NextResponse.redirect(new URL(target, request.url));
  current.cookies.getAll().forEach((cookie) => next.cookies.set(cookie));
  return next;
}
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|brand|fonts|demo-venues|demo-products|favicon.ico|manifest.webmanifest).*)",
  ],
};
