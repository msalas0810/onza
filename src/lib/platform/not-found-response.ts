import { NextResponse, type NextRequest } from "next/server";

/**
 * 404 de «denegar por defecto». Una persona que navega recibe una página con la marca (misma tipografía local, mismos colores
 * que `design/tokens.css`); una llamada de API o una herramienta recibe el texto plano de siempre. El estado y el
 * `cache-control` no cambian, y la página no revela si la ruta existe tras una puerta o no existe.
 */
const PAGE = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>No encontramos esta página · Onza</title>
<style>
@font-face{font-family:Inter;src:url(/fonts/InterVariable.woff2) format("woff2");font-weight:100 900;font-display:swap}
:root{color-scheme:dark light;--bg:#0D0D0E;--text:#F4F1ED;--muted:#A8A29B;--dot:#B33A4C;--line:#2A2A2D}
@media(prefers-color-scheme:light){:root{--bg:#F4F1ED;--text:#0D0D0E;--muted:#5F5A54;--dot:#741F2C;--line:#DCD6CE}}
body{margin:0;min-height:100dvh;display:grid;align-content:center;gap:24px;padding:24px;box-sizing:border-box;background:var(--bg);color:var(--text);font:400 1rem/1.5 Inter,system-ui,sans-serif;font-feature-settings:"cv11"}
main{display:grid;gap:12px;max-width:28rem;margin-inline:auto;width:100%}
.eyebrow{margin:0;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
h1{margin:0;font-size:clamp(2.5rem,13vw,3.5rem);line-height:.95;letter-spacing:-.04em;font-weight:600}
h1::after{content:".";color:var(--dot)}
p{margin:0;color:var(--muted)}
hr{width:100%;border:0;border-top:2px dashed var(--line);margin:12px 0}
a.go{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 24px;border-radius:10px;background:var(--text);color:var(--bg);font-weight:600;text-decoration:none}
picture{display:block;margin-bottom:24px}img{display:block;height:34px;width:auto}
a.go:focus-visible{outline:2px solid var(--dot);outline-offset:3px}
</style></head><body><main>
<picture><source media="(prefers-color-scheme:light)" srcset="/brand/onza-lockup.svg"><img src="/brand/onza-lockup-white.svg" alt="Onza" width="137" height="34"></picture>
<p class="eyebrow">Error 404</p>
<h1>Acá no hay nada</h1>
<hr>
<p>El enlace no existe o ya no está disponible. Volvé a explorar los locales.</p>
<p><a class="go" href="/">Explorar locales</a></p>
</main></body></html>`;

export function notFoundResponse(request: NextRequest) {
  const headers = { "cache-control": "no-store" };
  const wantsPage =
    request.method === "GET" &&
    !request.nextUrl.pathname.startsWith("/api/") &&
    (request.headers.get("accept") ?? "").includes("text/html");
  return wantsPage
    ? new NextResponse(PAGE, { status: 404, headers: { ...headers, "content-type": "text/html; charset=utf-8" } })
    : new NextResponse("Not Found", { status: 404, headers });
}
