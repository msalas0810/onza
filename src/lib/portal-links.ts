import type { Portal } from "@/lib/portal";

/**
 * Enlace hacia una ruta de OTRO portal. Cada portal vive en su propio host, así que un enlace relativo a una ruta de otro
 * portal daría 404. Las direcciones se fijan al compilar (NEXT_PUBLIC_URL_*; no son secretas). Sin ellas (desarrollo local o
 * despliegue único) el enlace queda relativo y todo se sirve desde el mismo host.
 */
export function portalHref(portal: Portal, path: string): string {
  const base = {
    clientes: process.env.NEXT_PUBLIC_URL_CLIENTES,
    negocios: process.env.NEXT_PUBLIC_URL_NEGOCIOS,
    admin: process.env.NEXT_PUBLIC_URL_ADMIN,
  }[portal];
  return base ? `${base.replace(/\/+$/, "")}${path}` : path;
}
