/**
 * Tres portales web con el mismo código y la misma base de Supabase. Cada despliegue (Worker) declara cuál es con
 * `ONZA_PORTAL` y solo sirve sus rutas; el resto responde 404 como si no existiera. Sin la variable (desarrollo local,
 * despliegues anteriores) se sirve todo, igual que antes.
 *
 *  - clientes: pedidos, pagos (simulados) y recompensas del consumidor.
 *  - negocios: personal y administración de bares y restaurantes (/panel, /staff, /admin/<local>, /equipo).
 *  - admin:    superadministrador de toda la plataforma (/admin*, /onza).
 *
 * Las sesiones también son independientes: cada portal vive en su propio host (cookies de sesión por host) y cada uno exige
 * su propio tipo de cuenta en la base (operador único / membresía / cliente). Esto es una capa más, no el control de acceso.
 */
export type Portal = "clientes" | "negocios" | "admin";
export const PORTALS: readonly Portal[] = ["clientes", "negocios", "admin"];

export function currentPortal(env: Record<string, string | undefined> = process.env): Portal | null {
  const value = env.ONZA_PORTAL;
  return PORTALS.includes(value as Portal) ? (value as Portal) : null;
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const ADMIN = new RegExp(
  "^/(admin(/(acceso|seguridad|empresas|establecimientos|usuarios|auditoria|finanzas|nueva-empresa|nuevo-establecimiento|pedidos|clientes|historial|negocios|economia|avatares|moderacion)(/[A-Za-z0-9-]+)*)?|onza(/[a-z]+)?|api/(platform-admin/(data|commands|drafts)|onza|platform))$",
);
const BUSINESS = new RegExp(
  `^/(panel(/.*)?|api/panel/.*|(admin|staff)/${UUID}(/qr)?|staff/${UUID}/(caja(/recibo/[^/]+)?|kds)|equipo(/.*)?|login|api/(team|summary|export|waitlist|loyalty|pos/commands))$`,
);
/** Compartido por los tres: estáticos, salud, retorno de autenticación y las llamadas de pedidos y entrega que usan el cliente y el personal. */
const SHARED = /^\/(_next|access|brand|fonts|demo-venues|demo-products|__nextjs)(\/|$)|^\/sesion-activa$|^\/(favicon\.ico|manifest\.webmanifest|auth\/callback|api\/health|api\/commands|api\/catalog|api\/orders|api\/delivery|api\/demo-session|api\/auth\/google|api\/auth\/google\/nonce)$/;

/** ¿A qué portal pertenece la ruta? `shared` la sirven todos. Lo no clasificado es del portal de clientes. */
export function portalOf(path: string): Portal | "shared" {
  const clean = path.split("?")[0].replace(/\/+$/, "") || "/";
  if (SHARED.test(clean)) return "shared";
  if (ADMIN.test(clean)) return "admin";
  if (BUSINESS.test(clean)) return "negocios";
  return "clientes";
}

/** ¿Sirve este portal esta ruta? (`null` = sin portal fijo: se sirve todo). */
export function portalServes(portal: Portal | null, path: string): boolean {
  if (!portal) return true;
  const owner = portalOf(path);
  // El acceso heredado del rol `onza` (/onza) inicia sesión en /equipo/acceso: el portal admin lo sirve también (PEN-028).
  if (portal === "admin" && /^\/equipo\/acceso\/?$/.test(path.split("?")[0])) return true;
  return owner === "shared" || owner === portal;
}

/** Página de inicio de cada portal: la raíz de negocios y de admin lleva a su panel. */
export const PORTAL_HOME: Record<Portal, string> = { clientes: "/", negocios: "/panel", admin: "/admin/acceso" };
