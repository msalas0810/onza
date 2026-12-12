/**
 * Inventario de rutas: toda ruta de la aplicación debe estar clasificada como pública, de empresa o de plataforma.
 * Una ruta sin clasificar se DENIEGA (404): el proxy la bloquea y una prueba falla si se agrega una ruta sin clasificar.
 *
 *  - public:   cara al consumidor, acceso, catálogo, estáticos y llamadas por token (la sesión de cada pantalla se exige en la ruta).
 *  - company:  personal de un local o de una empresa; la ruta exige una membresía.
 *  - platform: solo el superadministrador.
 *
 * `gate` documenta la comprobación REAL de cada ruta (no solo su etiqueta):
 *  - operator:    guardPlatformRequest / requirePlatformPage (un solo correo, verificado, sesión viva, segundo factor en acciones sensibles).
 *  - legacy-onza: rutas de economía (/onza y sus API). Desde 048 `is_onza()` es solo el operador único con Google; la membresía `onza` quedó inerte. Las páginas se resuelven en el proxy como las de plataforma (404 real).
 *  - member:      membresía de local o de empresa.
 *  - session:     cuenta de cliente con sesión.
 *  - token:       invitación o enlace con token secreto.
 *  - none:        sin control (catálogo, estáticos, acceso).
 */
export type RouteClass = "public" | "company" | "platform";
export type RouteGate = "operator" | "legacy-onza" | "member" | "session" | "token" | "none";
export type RouteRule = { pattern: RegExp; cls: RouteClass; gate: RouteGate; note?: string };

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
/** Páginas estáticas del panel de plataforma (conviven con /admin/[venueId], que es un uuid). */
export const PLATFORM_PAGES = ["seguridad", "empresas", "establecimientos", "usuarios", "auditoria", "finanzas", "nueva-empresa", "nuevo-establecimiento", "pedidos", "clientes", "historial", "negocios", "economia", "avatares", "moderacion"] as const;

export const ROUTE_RULES: readonly RouteRule[] = [
  // --- Plataforma (superadministrador) ---
  { pattern: /^\/admin$/, cls: "platform", gate: "operator" },
  { pattern: new RegExp(`^/admin/(${PLATFORM_PAGES.join("|")})(/[A-Za-z0-9-]+)*$`), cls: "platform", gate: "operator" },
  { pattern: /^\/api\/platform-admin\/(data|commands|drafts)$/, cls: "platform", gate: "operator" },
  { pattern: /^\/onza(\/[a-z]+)?$/, cls: "platform", gate: "legacy-onza", note: "Economía, catálogo y moderación. Desde 048 la puerta es solo el operador único con sesión de Google." },
  { pattern: /^\/api\/(onza|platform)$/, cls: "platform", gate: "legacy-onza", note: "Idem." },

  // --- Públicas por diseño (acceso del operador y de empresas, invitaciones por token) ---
  { pattern: /^\/admin\/acceso$/, cls: "public", gate: "none", note: "Inicio de sesión del operador: no revela nada del panel." },
  { pattern: /^\/panel\/acceso$/, cls: "public", gate: "none" },
  { pattern: /^\/panel\/invitacion\/[A-Za-z0-9_-]{20,100}$/, cls: "public", gate: "token" },
  { pattern: /^\/api\/panel\/invitations\/lookup$/, cls: "public", gate: "token" },

  // --- Empresa ---
  { pattern: /^\/panel(\/(clientes|personal|menu|horarios|inventario|ventas|caja|insumos))?$/, cls: "company", gate: "member" },
  { pattern: /^\/api\/panel\/(data|commands|invitations\/accept-self)$/, cls: "company", gate: "member" },
  { pattern: new RegExp(`^/(admin|staff)/${UUID}(/qr)?$`), cls: "company", gate: "member" },
  { pattern: new RegExp(`^/staff/${UUID}/(caja(/recibo/[^/]+)?|kds|mesas)$`), cls: "company", gate: "member", note: "Caja, mesas y cocina: la base decide el nivel (pos_level); el recibo valida el id y lo lee por RPC; el Mega Admin entra con su propia cuenta." },
  { pattern: /^\/api\/pos\/commands$/, cls: "company", gate: "member", note: "Comandos de caja: cada función pos_* valida rol, local y montos." },
  { pattern: /^\/equipo(\/(locales|clave))$/, cls: "company", gate: "member" },
  { pattern: /^\/api\/(team|summary|export|waitlist|delivery|loyalty)$/, cls: "company", gate: "member" },

  // --- Públicas: consumidor, acceso, catálogo y estáticos ---
  { pattern: /^\/$/, cls: "public", gate: "none" },
  { pattern: /^\/equipo\/acceso$/, cls: "public", gate: "none" },
  { pattern: /^\/(acceso|confirmar|recuperar|restablecer|login|onboarding|sesion-activa|policies|design-system)$/, cls: "public", gate: "none" },
  { pattern: /^\/v\/[A-Za-z0-9-]+(\/p\/[0-9a-f-]{36})?$/, cls: "public", gate: "none" },
  { pattern: /^\/(cart|checkout|cuenta|settings|amigos|actividad|avatar|bares|historias|juego|ranking|tienda)$/, cls: "public", gate: "session" },
  { pattern: new RegExp(`^/orders(/${UUID})?$`), cls: "public", gate: "session" },
  { pattern: /^\/auth\/callback$/, cls: "public", gate: "none" },
  { pattern: /^\/api\/(catalog|commands|orders|social|game|game\/coins|rewards|health)$/, cls: "public", gate: "session" },
  { pattern: /^\/api\/auth\/google(\/nonce)?$/, cls: "public", gate: "none", note: "Inicio de sesión con Google: verifica el ID token, el nonce y la política del portal en el servidor." },
  { pattern: /^\/api\/auth\/password$/, cls: "public", gate: "none", note: "Entrar con correo o @usuario: resuelve el usuario en el servidor, con límites por identificador e IP y sin revelar si existe." },
  { pattern: /^\/api\/auth\/guest-ticket(\/claim)?$/, cls: "public", gate: "session", note: "Comprobante firmado de invitado y traslado de sus pedidos al entrar (solo la propia sesión)." },
  { pattern: /^\/api\/auth\/phone\/(send|verify)$/, cls: "public", gate: "none", note: "Código por SMS: límites por teléfono e IP en la base antes de enviar o verificar." },
  { pattern: /^\/api\/demo-session$/, cls: "public", gate: "none", note: "Solo en el sandbox y con código de tester." },
  { pattern: /^\/interno$/, cls: "public", gate: "none", note: "Herramientas de prueba: 404 fuera del sandbox; dentro, pide el código de tester para abrir cualquier rol." },
  { pattern: /^\/(_next|access|brand|fonts|demo-venues|demo-products)\//, cls: "public", gate: "none", note: "Archivos estáticos." },
  { pattern: /^\/(favicon\.ico|manifest\.webmanifest)$/, cls: "public", gate: "none" },
  { pattern: /^\/__nextjs/, cls: "public", gate: "none", note: "Herramientas internas de Next en desarrollo." },
];

/** Clasificación de una ruta concreta; `null` si no está en el inventario (se deniega). */
export function classifyRoute(path: string): RouteRule | null {
  const clean = path.split("?")[0].replace(/\/+$/, "") || "/";
  return ROUTE_RULES.find((rule) => rule.pattern.test(clean)) ?? null;
}

/** Denegar por defecto: solo pasa lo que está en el inventario. */
export const isRouteInventoried = (path: string) => classifyRoute(path) !== null;
