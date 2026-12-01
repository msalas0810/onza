/**
 * Mapa del Mega Admin. Cada entrada apunta a una pantalla que EXISTE y funciona; los módulos que todavía no tienen pantalla no
 * aparecen (no hay botones sin función). El estado por módulo está en docs/negocio/mega-admin-2.md.
 */
export type NavItem = { id: string; href: string; label: string; icon: NavIcon; keywords?: string };
export type NavGroup = { label: string; items: readonly NavItem[] };
export type NavIcon =
  | "dashboard" | "building" | "store" | "plus" | "receipt" | "users" | "wallet" | "coins" | "trophy" | "shield"
  | "history" | "audit" | "lock" | "catalog" | "user";

export const NAV_GROUPS = [
  { label: "General", items: [{ id: "resumen", href: "/admin", label: "Dashboard", icon: "dashboard", keywords: "inicio kpi resumen" }] },
  {
    label: "Negocios",
    items: [
      { id: "empresas", href: "/admin/empresas", label: "Empresas", icon: "building", keywords: "organizaciones clientes contratos" },
      { id: "establecimientos", href: "/admin/establecimientos", label: "Establecimientos", icon: "store", keywords: "locales sucursales bares qr" },
      { id: "nueva-empresa", href: "/admin/nueva-empresa", label: "Nueva empresa", icon: "plus", keywords: "alta asistente crear negocio" },
      { id: "catalogo", href: "/onza/catalogo", label: "Catálogo de avatares", icon: "catalog", keywords: "artículos tienda importar" },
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
    label: "Dinero y fidelización",
    items: [
      { id: "finanzas", href: "/admin/finanzas", label: "Finanzas", icon: "wallet", keywords: "comisiones facturas transacciones conciliación" },
      { id: "economia", href: "/onza/economia", label: "Puntos, juego y campañas", icon: "coins", keywords: "xp niveles monedas cashback referidos" },
      { id: "moderacion", href: "/onza/moderacion", label: "Moderación", icon: "trophy", keywords: "historias reportes fraude" },
    ],
  },
  {
    label: "Sistema",
    items: [
      { id: "usuarios", href: "/admin/usuarios", label: "Usuarios y permisos", icon: "users", keywords: "miembros operadores roles" },
      { id: "historial", href: "/admin/historial", label: "Historial y papelera", icon: "history", keywords: "versiones restaurar deshacer borradores" },
      { id: "auditoria", href: "/admin/auditoria", label: "Auditoría", icon: "audit", keywords: "registro acciones" },
      { id: "seguridad", href: "/admin/seguridad", label: "Seguridad", icon: "lock", keywords: "segundo factor totp" },
    ],
  },
] as const satisfies readonly NavGroup[];

export type PlatformSection = (typeof NAV_GROUPS)[number]["items"][number]["id"];
export const NAV_ITEMS: readonly NavItem[] = NAV_GROUPS.flatMap((g) => g.items as readonly NavItem[]);
export const navItem = (id: PlatformSection) => NAV_ITEMS.find((i) => i.id === id);
export const navGroupOf = (id: PlatformSection) => NAV_GROUPS.find((g) => (g.items as readonly NavItem[]).some((i) => i.id === id));
