// Cabeceras de seguridad de todas las respuestas (las aplica next.config.ts). Funciones puras para poder probarlas.
//
// CSP: `script-src` ya no queda abierto. Solo scripts propios y los de Google Identity Services (botón de Google).
// Sigue haciendo falta 'unsafe-inline': Next inserta su carga de datos en línea y hay un script de tema en el layout.
// Quitarlo exige nonces por petición (pendiente, ver docs/seguridad-acceso.md). Lo que sí cierra esta política:
// cargar scripts de otros dominios, enviar datos a orígenes ajenos (`connect-src`), incrustar marcos ajenos, `<base>`,
// formularios hacia afuera y plugins.

type Env = Record<string, string | undefined>;
type Header = { key: string; value: string };

const GOOGLE_ACCOUNTS = "https://accounts.google.com";

/** Origen del proyecto Supabase (https) y su equivalente wss para Realtime. Vacío si la URL no es válida. */
export function supabaseOrigins(url: string | undefined): { https: string; wss: string } {
  try {
    if (!url) return { https: "", wss: "" };
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return { https: "", wss: "" };
    return {
      https: parsed.origin,
      wss: `${parsed.protocol === "https:" ? "wss:" : "ws:"}//${parsed.host}`,
    };
  } catch {
    return { https: "", wss: "" };
  }
}

/** Orígenes https explícitos para diseños de avatares alojados fuera de Supabase (AVATAR_ASSET_ORIGINS, separados por coma). */
export function assetOrigins(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(origin));
}

/** Quién puede enmarcar la página. Por defecto nadie; las pantallas del Mega Admin solo las puede enmarcar el mismo origen (vista de revisión). */
export type FrameMode = "deny" | "same-origin";

export function contentSecurityPolicy(env: Env = process.env, frame: FrameMode = "deny"): string {
  const supabase = supabaseOrigins(env.NEXT_PUBLIC_SUPABASE_URL);
  const dev = env.NODE_ENV !== "production";
  const list = (...items: string[]) => items.filter(Boolean).join(" ");
  return [
    `default-src 'self'`,
    // 'unsafe-eval' solo en desarrollo (recarga en caliente de Next).
    `script-src ${list("'self'", "'unsafe-inline'", dev ? "'unsafe-eval'" : "", GOOGLE_ACCOUNTS)}`,
    `style-src ${list("'self'", "'unsafe-inline'", GOOGLE_ACCOUNTS)}`,
    `img-src ${list("'self'", "data:", "blob:", supabase.https, ...assetOrigins(env.AVATAR_ASSET_ORIGINS))}`,
    `font-src 'self' data:`,
    `connect-src ${list("'self'", supabase.https, supabase.wss, GOOGLE_ACCOUNTS)}`,
    // 'self' solo en páginas del Mega Admin (revisión visual): iframes del mismo origen.
    `frame-src ${list(frame === "same-origin" ? "'self'" : "", GOOGLE_ACCOUNTS)}`,
    `media-src 'self' blob: data:`,
    `worker-src 'self' blob:`,
    `manifest-src 'self'`,
    frame === "same-origin" ? `frame-ancestors 'self'` : `frame-ancestors 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `object-src 'none'`,
  ].join("; ");
}

export function securityHeaders(env: Env = process.env, frame: FrameMode = "deny"): Header[] {
  return [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: frame === "same-origin" ? "SAMEORIGIN" : "DENY" },
    // Con `no-referrer` el botón de Google (GSI) no recibe el origen de la página y responde «The given origin is not allowed for
    // the given client ID» aunque el origen esté registrado. Entre sitios solo se envía el origen (nunca ruta ni parámetros).
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    // Cámara: lector de QR de la barra. Ubicación: «Usar mi ubicación» de Explorar (se queda en el navegador). Con `geolocation=()`
    // el navegador la negaba siempre, aunque la persona la permitiera.
    { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(self)" },
    // Solo tiene efecto sobre https (los navegadores la ignoran en http local). Sin `preload`: es una decisión de dominio.
    { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
    // El botón de Google abre una ventana emergente que responde por postMessage: `same-origin` la rompería.
    { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
    { key: "Content-Security-Policy", value: contentSecurityPolicy(env, frame) },
  ];
}
