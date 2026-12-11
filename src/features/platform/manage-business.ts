/**
 * Destino de «Administrar negocio» desde el Mega Admin. Reutiliza las vistas del propietario: el panel de empresa cuando el local
 * tiene empresa, y la administración del local cuando no. El operador conserva su identidad; la base le da alcance de propietario.
 */
export function manageBusinessHref(target: { venueId?: string | null; organizationId?: string | null }): string {
  const { venueId, organizationId } = target;
  if (organizationId) return `/panel?empresa=${organizationId}${venueId ? `&local=${venueId}` : ""}`;
  if (venueId) return `/admin/${venueId}`;
  return "/admin/negocios";
}
