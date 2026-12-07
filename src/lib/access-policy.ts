/**
 * Access policy for the customer area and the team portal (pure, testable).
 * Source of truth for decisions: docs/producto/blueprint.md, section 0.
 * Customer area (/acceso) and team portal (/equipo/acceso) are separate; a valid session of
 * the wrong kind is never closed automatically: the person chooses (/sesion-activa).
 */
export type AccountKind = "none" | "guest" | "customer" | "staff";
export type Account = {
  kind: AccountKind;
  onboarded: boolean;
  /** Cuenta del equipo con contraseña temporal pendiente: no opera hasta cambiarla. */
  mustChangePassword?: boolean;
};

export const accountsRequired = (
  env: Record<string, string | undefined> = process.env,
) => env.ACCOUNTS_REQUIRED === "true";

/**
 * Invitados (`GUEST_ORDERS=true`): pueden explorar, armar el carrito, pedir y seguir sus pedidos sin cuenta. Todo lo demás del
 * consumidor (juego, amigos, tienda, premios, cuenta…) guarda datos o recompensas de una persona identificada y exige Google.
 */
export const guestOrdersAllowed = (
  env: Record<string, string | undefined> = process.env,
) => env.GUEST_ORDERS === "true";

/** `/bares` ya no es compra: es Explorar dentro de Social y pide cuenta como el resto (D-2026-12-07-05). */
const COMMERCE = /^\/(v|cart|checkout|orders)(\/|$)|^\/$/;
/**
 * Cuenta registrada sin perfil: lo único que puede abrir antes de completar el alta es su cuenta (para cerrar sesión). Todo lo
 * demás la lleva a /onboarding con el destino guardado, y al terminar vuelve ahí (el QR de una mesa incluido).
 */
const NO_PROFILE_OK = /^\/cuenta(\/|$)/;
const CUSTOMER = /^\/(v|cart|checkout|orders|cuenta|amigos|actividad|juego|tienda|avatar|ranking|bares|historias)(\/|$)|^\/$/;
const STAFF = /^\/(staff|admin|onza)(\/|$)|^\/equipo\/(locales|clave)$/;
const CUSTOMER_ENTRY = /^\/(acceso|confirmar|recuperar)$/;
/**
 * Panel del superadministrador (`/admin`, `/admin/empresas`, …) y panel de empresa (`/panel`): cada página decide su acceso en el
 * servidor (operador único o membresía de empresa). El operador y las personas de una empresa no son «cuenta de cliente» ni
 * necesariamente «cuenta del equipo» del modelo anterior, así que esta decisión por tipo de cuenta no se les aplica.
 * `/admin/<uuid>` (administrador de un local) NO entra acá: sigue siendo del equipo del local.
 */
const OWN_GATE = /^\/admin(\/(acceso|seguridad|empresas|establecimientos|usuarios|auditoria|finanzas|nueva-empresa|nuevo-establecimiento|pedidos|clientes|historial|negocios|economia|avatares|moderacion)(\/[A-Za-z0-9-]+)*)?$|^\/panel(\/[A-Za-z0-9_-]+)*$/;

const ONZA_PAGES = /^\/onza(\/[a-z]+)?$/;

/** Destino posterior al acceso, tomado del ?next= de la URL actual (solo rutas relativas del sitio). */
function afterEntry(search: string) {
  return safeNext(new URLSearchParams(search).get("next"));
}

/** Only same-site relative paths survive as post-login destinations. */
export function safeNext(value: string | null | undefined, fallback = "/") {
  if (!value || !value.startsWith("/") || value.startsWith("//"))
    return fallback;
  if (value.includes("\\") || /[\u0000-\u001f]/.test(value)) return fallback;
  return value;
}

/**
 * Returns a redirect target, or null when the request may continue. `search` (con su «?») viaja en el destino posterior al
 * acceso: el QR de una mesa (/v/local?spot=…) debe volver con su lugar después de entrar o crear la cuenta.
 */
export function decideAccess(
  path: string,
  account: Account,
  search = "",
  guests = false,
): string | null {
  const here = encodeURIComponent(path + search);
  const signedOutCustomer = account.kind === "none" || account.kind === "guest";
  if (path === "/login") return "/equipo/acceso";
  if (OWN_GATE.test(path)) return null;
  if (path === "/onboarding") {
    // Sin sesión (o como invitado): primero entrar o crear la cuenta, y después volver a completar el alta con su destino.
    if (signedOutCustomer) return `/acceso?next=${here}`;
    if (account.kind === "staff") return "/sesion-activa?want=cliente";
    return account.onboarded ? afterEntry(search) : null;
  }
  if (CUSTOMER.test(path)) {
    if (guests && account.kind === "guest")
      return COMMERCE.test(path) ? null : `/acceso?next=${here}&cuenta=1`;
    // Una cuenta sin perfil (recién creada o que abandonó el alta) la retoma antes de seguir; también con invitados.
    if (account.kind === "customer" && !account.onboarded)
      return NO_PROFILE_OK.test(path) ? null : `/onboarding?next=${here}`;
    if (signedOutCustomer) return `/acceso?next=${here}`;
    if (account.kind === "staff") return "/sesion-activa?want=cliente";
    if (!account.onboarded) return `/onboarding?next=${here}`;
    return null;
  }
  // Economía, catálogo y moderación: la puerta es de la base (operador único o membresía `onza`); cada página la comprueba.
  if (ONZA_PAGES.test(path) && !account.mustChangePassword) return null;
  if (STAFF.test(path)) {
    if (signedOutCustomer) return `/equipo/acceso?next=${here}`;
    if (account.kind === "customer") return "/sesion-activa?want=equipo";
    // Contraseña temporal pendiente: lo único permitido es cambiarla, en la navegación y en la API.
    if (account.mustChangePassword && path !== "/equipo/clave")
      return "/equipo/clave";
    return null;
  }
  if (CUSTOMER_ENTRY.test(path)) {
    if (account.kind === "staff") return "/sesion-activa?want=cliente";
    // Ya con cuenta: vuelve exactamente a la sección de origen (el destino viaja en ?next=).
    if (account.kind === "customer")
      return account.onboarded
        ? afterEntry(search)
        : `/onboarding?next=${encodeURIComponent(afterEntry(search))}`;
    return null;
  }
  if (path === "/equipo/acceso" && account.kind === "customer")
    return "/sesion-activa?want=equipo";
  if (path === "/sesion-activa" && signedOutCustomer) return "/acceso";
  return null;
}
