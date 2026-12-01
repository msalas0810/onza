/**
 * Mapa del Mega Admin. Cada entrada apunta a una pantalla que EXISTE y funciona; los módulos que todavía no tienen pantalla no
 * aparecen (no hay botones sin función). «Empresas y locales» junta lista, alta, duplicado, personal, QR y papelera. El estado por módulo está en docs/negocio/mega-admin-2.md.
 */
export type NavItem = { id: string; href: string; label: string; icon: NavIcon; keywords?: string };
export type NavGroup = { label: string; items: readonly NavItem[] };
export type NavIcon =
  | "dashboard" | "building" | "store" | "plus" | "receipt" | "users" | "wallet" | "coins" | "trophy" | "shield"
  | "history" | "audit" | "lock" | "catalog" | "user";

export const NAV_GROUPS = [
  { label: "Inicio", items: [{ id: "resumen", href: "/admin", label: "Panel", icon: "dashboard", keywords: "inicio dashboard kpi resumen atajos" }] },
  {
    label: "Negocios",
    items: [
      { id: "negocios", href: "/admin/negocios", label: "Empresas y locales", icon: "building", keywords: "empresas organizaciones establecimientos locales sucursales bares crear duplicar archivar eliminar personal qr contratos nueva" },
    ],
  },
  {
    label: "Operación",
    items: [
      { id: "pedidos", href: "/admin/pedidos", label: "Pedidos", icon: "receipt", keywords: "órdenes mesa retiro anticipado" },
      { id: "clientes", href: "/admin/clientes", label: "Clientes", icon: "user", keywords: "consumidores cuentas perfiles" },
    ],
  },
  {
    label: "Dinero",
    items: [{ id: "finanzas", href: "/admin/finanzas", label: "Finanzas", icon: "wallet", keywords: "comisiones facturas transacciones conciliación" }],
  },
  {
    label: "Fidelización y juego",
    items: [
      { id: "economia", href: "/admin/economia", label: "Economía y campañas", icon: "coins", keywords: "puntos cashback xp niveles monedas referidos campañas monetización" },
      { id: "avatares", href: "/admin/avatares", label: "Catálogo de avatares", icon: "catalog", keywords: "artículos tienda importar csv" },
      { id: "moderacion", href: "/admin/moderacion", label: "Moderación de historias", icon: "trophy", keywords: "historias reportes fraude" },
    ],
  },
  {
    label: "Sistema",
    items: [
      { id: "usuarios", href: "/admin/usuarios", label: "Usuarios y permisos", icon: "users", keywords: "miembros operadores roles" },
      { id: "historial", href: "/admin/historial", label: "Historial y papelera", icon: "history", keywords: "versiones restaurar deshacer borradores papelera eliminados" },
      { id: "auditoria", href: "/admin/auditoria", label: "Auditoría", icon: "audit", keywords: "registro acciones" },
      { id: "seguridad", href: "/admin/seguridad", label: "Seguridad", icon: "lock", keywords: "segundo factor totp" },
    ],
  },
] as const satisfies readonly NavGroup[];

export type PlatformSection = (typeof NAV_GROUPS)[number]["items"][number]["id"];
export const NAV_ITEMS: readonly NavItem[] = NAV_GROUPS.flatMap((g) => g.items as readonly NavItem[]);
export const navItem = (id: PlatformSection) => NAV_ITEMS.find((i) => i.id === id);
export const navGroupOf = (id: PlatformSection) => NAV_GROUPS.find((g) => (g.items as readonly NavItem[]).some((i) => i.id === id));
