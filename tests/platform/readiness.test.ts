import { describe, expect, it } from "vitest";
import { listGaps, venueReadiness } from "@/features/platform/readiness";
import type { VenueDetail } from "@/features/platform/types";

const venue = (patch: Partial<VenueDetail["venue"]> = {}): VenueDetail["venue"] => ({
  id: "v1", name: "Bar", slug: "bar", zone: "Centro", hours: "Lun a sáb 6 p. m. a 2 a. m.", eta_minutes: 10, open_state: "open", paused: false,
  publication_status: "published", suspended_at: null, suspended_reason: null, demo_listed: true, brand_color: null, capacity: 20, auto_accept: false,
  service_modes: { dine_in: true, pickup: true, delivery: { enabled: false, zones: [], fee_minor: 0, min_order_minor: 0 } }, ...patch,
});
const full = (patch: Partial<VenueDetail> = {}) => ({
  detail: { venue: venue(), organization: { id: "o1", name: "Grupo", slug: "grupo", status: "active" }, staff: [{ user_id: "u1", email: "a@b.c", role: "admin", status: "active" }], spots: 4, ...patch },
  menu: { products: [{ id: "p1", category_id: "c1", name: "Spritz", price_minor: 5000, available: true }] },
});

describe("venueReadiness", () => {
  it("un local completo está listo", () => {
    const r = venueReadiness(full());
    expect(r.ready).toBe(true);
    expect(r.done).toBe(r.total);
  });
  it("un local recién creado dice qué falta, en orden", () => {
    const r = venueReadiness({
      detail: { venue: venue({ hours: "", publication_status: "draft" }), organization: null, staff: [], spots: 0 },
      menu: { products: [] },
    });
    expect(r.ready).toBe(false);
    expect(r.items.filter((i) => !i.done).map((i) => i.fix)).toEqual(["Asignar empresa", "Cargar menú", "Cargar horario", "Invitar al equipo", "Armar plano", "Publicar"]);
  });
  it("no cuenta productos archivados ni agotados, ni personal pendiente", () => {
    const r = venueReadiness({
      ...full(),
      menu: { products: [{ id: "p1", category_id: "c", name: "A", price_minor: 1, available: false }, { id: "p2", category_id: "c", name: "B", price_minor: 1, available: true, archived: true }] },
      detail: { ...full().detail, staff: [{ user_id: "u", email: null, role: "bartender", status: "invited" }] },
    });
    expect(r.items.find((i) => i.fix === "Cargar menú")?.done).toBe(false);
    expect(r.items.find((i) => i.fix === "Invitar al equipo")?.done).toBe(false);
  });
  it("sin mesa no pide plano", () => {
    const r = venueReadiness(full({ venue: venue({ service_modes: { dine_in: false, pickup: true, delivery: { enabled: false, zones: [], fee_minor: 0, min_order_minor: 0 } } }), spots: 0 }));
    expect(r.items.find((i) => i.text.startsWith("Retiro en barra"))?.done).toBe(true);
  });
  it("un local suspendido no está publicado", () => {
    expect(venueReadiness(full({ venue: venue({ suspended_at: "2026-12-01T00:00:00Z" }) })).ready).toBe(false);
  });
});

describe("listGaps", () => {
  it("lista solo lo que la lista conoce", () => {
    expect(listGaps({ organization_id: null, publication_status: "draft", suspended: false, directory_visible: false })).toEqual(["empresa", "publicar"]);
    expect(listGaps({ organization_id: "o", publication_status: "published", suspended: false, directory_visible: false })).toEqual(["directorio"]);
    expect(listGaps({ organization_id: "o", publication_status: "published", suspended: false, directory_visible: true })).toEqual([]);
    expect(listGaps({ organization_id: null, publication_status: "published", suspended: true, directory_visible: true })).toEqual(["suspendido"]);
  });
});
