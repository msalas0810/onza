/**
 * Matriz de paridad propietario ↔ Mega Admin.
 *
 * Cada RPC que usan las pantallas del propietario se clasifica por el predicado de autorización de la base que la protege:
 *  - `org`:   reglas de empresa (private.org_role / org_scope / org_venue_access). Migración 064: el operador tiene alcance de propietario.
 *  - `venue`: reglas de local (private.is_staff → is_onza → operador). Ya incluían al operador desde la 048.
 *  - `own`:   datos de la propia cuenta o flujos de la persona (no son administración del negocio).
 *
 * tests/platform/owner-parity.test.ts recorre el código del propietario y falla si aparece una RPC que no está aquí: así no se puede
 * agregar una capacidad al panel del propietario sin decidir cómo la alcanza el Mega Admin (una sola implementación, dos accesos).
 */
export type ParityKind = "org" | "venue" | "own";

export const OWNER_RPCS: Record<string, ParityKind> = {
  // Panel de empresa (/panel): resumen, clientes, menú, personal, finanzas, preventa, ajustes.
  org_my: "org",
  org_summary: "org",
  org_customers: "org",
  org_menu: "org",
  org_staff_list: "org",
  org_billing_get: "org",
  org_finance_report: "org",
  org_invitation_create: "org",
  org_invitation_resend: "org",
  org_invitation_revoke: "org",
  org_member_set: "org",
  org_member_remove: "org",
  org_venue_settings_save: "org",
  org_venue_preorder_save: "org",
  // Operación del local (/admin/[venueId], /barra): equipo, inventario, ventas, entrega, fidelización.
  list_venue_team: "venue",
  team_set_role: "venue",
  team_revoke: "venue",
  stock_overview: "venue",
  stock_set: "venue",
  stock_adjust: "venue",
  venue_summary: "venue",
  venue_summary_range: "venue",
  venue_finance_report: "venue",
  venue_orders_export: "venue",
  bar_availability: "venue",
  order_cancel_note: "venue",
  loyalty_config: "venue",
  loyalty_summary: "venue",
  loyalty_program_save: "venue",
  loyalty_rule_save: "venue",
  loyalty_campaign_save: "venue",
  loyalty_redeem_settings_save: "venue",
  venue_social_settings_get: "venue",
  venue_social_settings_save: "venue",
  // Cuenta de la propia persona o flujos de acceso: no son administración del negocio.
  current_account: "own",
  loyalty_account: "own",
  staff_password_login_enabled: "own",
  invitation_lookup: "own",
  invitation_accept_self: "own",
};

/** Capacidades del propietario y cómo las alcanza el Mega Admin (para el reporte y la documentación). */
export const PARITY_MATRIX: { area: string; owner: string; mega: string }[] = [
  { area: "Empresas, locales, ficha, estado y papelera", owner: "—", mega: "/admin/negocios, /admin/empresas, /admin/establecimientos (global)" },
  { area: "Resumen, ventas, clientes y finanzas de la empresa", owner: "/panel", mega: "«Administrar negocio» → /panel (misma vista, org_* con alcance de operador)" },
  { area: "Menú, categorías, productos, fotos, precios", owner: "/panel/menu, /admin/[venueId]", mega: "Mismas vistas; RLS e is_staff incluyen al operador" },
  { area: "Inventario y stock", owner: "/panel/inventario", mega: "Misma vista (stock_* vía is_staff)" },
  { area: "Horarios, servicio y preventa", owner: "/panel/horarios", mega: "Misma vista (org_venue_settings_save, org_venue_preorder_save)" },
  { area: "Personal, invitaciones y roles", owner: "/panel/personal, /admin/[venueId]", mega: "Misma vista; org_member_*, org_invitation_*, team_* y team_attach (065)" },
  { area: "Mesas, barras, puntos de entrega y plano", owner: "/admin/[venueId]", mega: "Misma vista (venue_spot_*, venue_map_* vía is_staff)" },
  { area: "Pedidos: estados, cancelaciones, reembolsos", owner: "/barra, /admin/[venueId]", mega: "Mismas vistas y comandos (onza_command ya acepta al operador); además /admin/pedidos" },
  { area: "Fidelización: puntos, cashback, campañas", owner: "/admin/[venueId] (loyalty_*)", mega: "Misma vista (loyalty_* vía is_staff); además /admin/economia" },
  { area: "Facturación, comisiones, suscripción", owner: "/panel/ventas (lectura)", mega: "/admin/finanzas (edición global) + lectura en /panel" },
  { area: "Bitácora y versiones", owner: "—", mega: "/admin/auditoria, /admin/historial (zz_track_version + operator_change_audit)" },
];
