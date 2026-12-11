import type { ChecklistItem } from "@/components/ui/primitives";
import type { VenueDetail, MenuView } from "./types";

/**
 * «Qué le falta para operar»: lo mínimo para que un local reciba su primer pedido de verdad. Es una lectura de datos que
 * el Mega Admin ya tiene (ficha del local, menú, personal, lugares); no guarda nada ni cambia permisos.
 */
export type Readiness = { items: ChecklistItem[]; done: number; total: number; ready: boolean };

export function venueReadiness({
  detail,
  menu,
}: {
  detail: Pick<VenueDetail, "venue" | "organization" | "staff" | "spots">;
  menu: Pick<MenuView, "products">;
}): Readiness {
  const { venue, organization, staff, spots } = detail;
  const base = `/admin/establecimientos/${venue.id}`;
  const products = menu.products.filter((p) => !p.archived && p.available).length;
  const activeStaff = staff.filter((s) => s.status === "active").length;
  const items: ChecklistItem[] = [
    {
      done: !!organization,
      text: organization ? `Empresa: ${organization.name}` : "Sin empresa asignada",
      href: `${base}?tab=personal`,
      fix: "Asignar empresa",
    },
    {
      done: products > 0,
      text: products > 0 ? `${products} ${products === 1 ? "producto disponible" : "productos disponibles"} en el menú` : "El menú no tiene productos disponibles",
      href: `${base}?tab=menu`,
      fix: "Cargar menú",
    },
    {
      done: !!venue.hours?.trim(),
      text: venue.hours?.trim() ? `Horario: ${venue.hours}` : "Falta el horario",
      href: `${base}#datos`,
      fix: "Cargar horario",
    },
    {
      done: activeStaff > 0,
      text: activeStaff > 0 ? `${activeStaff} ${activeStaff === 1 ? "persona" : "personas"} del equipo` : "Nadie del equipo asignado",
      href: `${base}?tab=personal`,
      fix: "Invitar al equipo",
    },
    {
      done: !venue.service_modes.dine_in || spots > 0,
      text: !venue.service_modes.dine_in ? "Retiro en barra (sin plano)" : spots > 0 ? `${spots} ${spots === 1 ? "lugar" : "lugares"} para entrega en mesa` : "Entrega en mesa sin lugares ni plano",
      href: `/admin/${venue.id}?tab=entrega`,
      fix: "Armar plano",
    },
    {
      done: venue.publication_status === "published" && !venue.suspended_at,
      text: venue.suspended_at ? "Suspendido" : venue.publication_status === "published" ? "Publicado" : "Todavía en borrador",
      href: `${base}#acciones`,
      fix: "Publicar",
    },
  ];
  const done = items.filter((i) => i.done).length;
  return { items, done, total: items.length, ready: done === items.length };
}

/** En la lista solo se conoce una parte (empresa, publicación, directorio): lo que se ve acá es lo mínimo que falta, no todo. */
export function listGaps(v: {
  organization_id: string | null;
  publication_status: string;
  suspended: boolean;
  directory_visible: boolean;
}): string[] {
  if (v.suspended) return ["suspendido"];
  const gaps: string[] = [];
  if (!v.organization_id) gaps.push("empresa");
  if (v.publication_status === "draft") gaps.push("publicar");
  else if (v.publication_status === "published" && !v.directory_visible) gaps.push("directorio");
  return gaps;
}
