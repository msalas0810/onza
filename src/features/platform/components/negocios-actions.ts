"use client";
import type { ApiResult } from "./platform-api";
import { notify, recordInverse, type Cmd } from "./undo-stack";

/**
 * Mover a la papelera, restaurar y duplicar, iguales en la lista, el detalle y la papelera. «Eliminar» NUNCA borra de verdad:
 * archiva el local (o cierra la empresa), que conserva personal, plano, menú y pedidos y se restaura al instante. El borrado
 * definitivo vive solo en la papelera y pide escribir el nombre. Cada acción deja su comando inverso para «Deshacer».
 */
type Api = { command: <T = unknown>(body: Record<string, unknown>, options?: { track?: boolean }) => Promise<ApiResult<T>> };
type Named = { id: string; name: string };
export type ActionResult = { ok: true; done: Named[] } | { ok: false; message: string; done: Named[] };

const venueCmd = (id: string, action: "archive" | "unarchive"): Cmd => ({ command: "venue_status", id, action, reason: "" });
const orgCmd = (id: string, status: "active" | "closed", reason: string): Cmd => ({ command: "org_status", id, status, reason });
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

async function runAll(api: Api, items: Named[], body: (item: Named) => Cmd): Promise<ActionResult> {
  const done: Named[] = [];
  for (const item of items) {
    const r = await api.command(body(item), { track: false });
    if (!r.ok) return { ok: false, message: `${item.name}: ${r.message}`, done };
    done.push(item);
  }
  return { ok: true, done };
}

/** Mueve locales a la papelera (los archiva). Se puede deshacer. */
export async function trashVenues(api: Api, venues: Named[]): Promise<ActionResult> {
  const r = await runAll(api, venues, (v) => venueCmd(v.id, "archive"));
  if (r.done.length) {
    const label = r.done.length === 1 ? `«${r.done[0].name}»` : `${r.done.length} locales`;
    recordInverse(`mover ${label} a la papelera`, r.done.map((v) => venueCmd(v.id, "unarchive")), r.done.map((v) => venueCmd(v.id, "archive")));
    notify(
      r.ok
        ? `${label} ${plural(r.done.length, "se movió", "se movieron")} a la papelera. Se conserva todo: personal, menú y pedidos.`
        : `Se movieron ${r.done.length} a la papelera, pero se detuvo en un error: ${r.message}`,
      { undoable: true, trash: true, tone: r.ok ? "ok" : "warn" },
    );
  } else if (!r.ok) notify(r.message, { tone: "bad" });
  return r;
}

/** Saca locales de la papelera. Vuelven como borrador: hay que publicarlos otra vez. */
export async function restoreVenues(api: Api, venues: Named[]): Promise<ActionResult> {
  const r = await runAll(api, venues, (v) => venueCmd(v.id, "unarchive"));
  if (r.done.length) {
    const label = r.done.length === 1 ? `«${r.done[0].name}»` : `${r.done.length} locales`;
    recordInverse(`restaurar ${label}`, r.done.map((v) => venueCmd(v.id, "archive")), r.done.map((v) => venueCmd(v.id, "unarchive")));
    notify(`${label} ${plural(r.done.length, "volvió", "volvieron")} a Empresas y locales como borrador. Publíquelo de nuevo cuando quiera.`, { undoable: true });
  } else if (!r.ok) notify(r.message, { tone: "bad" });
  return r;
}

/** Cierra empresas (las manda a la papelera). Sus locales no se tocan. */
export async function trashOrgs(api: Api, orgs: Named[]): Promise<ActionResult> {
  const r = await runAll(api, orgs, (o) => orgCmd(o.id, "closed", "Movida a la papelera desde el panel"));
  if (r.done.length) {
    const label = r.done.length === 1 ? `«${r.done[0].name}»` : `${r.done.length} empresas`;
    recordInverse(`mover ${label} a la papelera`, r.done.map((o) => orgCmd(o.id, "active", "Restaurada con Deshacer")), r.done.map((o) => orgCmd(o.id, "closed", "Movida a la papelera desde el panel")));
    notify(`${label} ${plural(r.done.length, "se movió", "se movieron")} a la papelera (queda cerrada). Sus locales y datos siguen ahí.`, { undoable: true, trash: true, tone: r.ok ? "ok" : "warn" });
  } else if (!r.ok) notify(r.message, { tone: "bad" });
  return r;
}

export async function restoreOrgs(api: Api, orgs: Named[]): Promise<ActionResult> {
  const r = await runAll(api, orgs, (o) => orgCmd(o.id, "active", "Restaurada desde la papelera"));
  if (r.done.length) {
    const label = r.done.length === 1 ? `«${r.done[0].name}»` : `${r.done.length} empresas`;
    recordInverse(`restaurar ${label}`, r.done.map((o) => orgCmd(o.id, "closed", "Movida a la papelera desde el panel")), r.done.map((o) => orgCmd(o.id, "active", "Restaurada desde la papelera")));
    notify(`${label} ${plural(r.done.length, "volvió", "volvieron")} a operar.`, { undoable: true });
  } else if (!r.ok) notify(r.message, { tone: "bad" });
  return r;
}

/** Copia un local como borrador cerrado, sin pedidos ni personal. Deshacer lo manda a la papelera. */
export async function duplicateVenue(api: Api, venue: Named): Promise<ActionResult & { copy?: { id: string; name: string } }> {
  const r = await api.command<{ venue_id: string; name: string; slug: string; products: number }>({ command: "venue_duplicate", id: venue.id }, { track: false });
  if (!r.ok) {
    notify(`No se pudo duplicar «${venue.name}»: ${r.message}`, { tone: "bad" });
    return { ok: false, message: r.message, done: [] };
  }
  const copy = { id: r.result.venue_id, name: r.result.name };
  recordInverse(`duplicar «${venue.name}»`, [venueCmd(copy.id, "archive")], [venueCmd(copy.id, "unarchive")]);
  notify(`Se creó «${copy.name}» como borrador cerrado, con ${r.result.products} productos y sin personal ni pedidos.`, {
    undoable: true,
    link: { href: `/admin/establecimientos/${copy.id}`, label: "Abrir la copia" },
  });
  return { ok: true, done: [venue], copy };
}

/** Borra para siempre (solo desde la papelera). Local: archivado y sin pedidos. Las versiones quedan para restaurarlo desde el historial. */
export async function purgeVenue(api: Api, venue: { id: string; slug: string; name: string }, typed: string): Promise<string | null> {
  const r = await api.command({ command: "venue_delete", id: venue.id, confirmSlug: typed });
  if (!r.ok) return r.message;
  notify(`«${venue.name}» se borró para siempre. Su menú todavía se puede recuperar desde Eliminados definitivamente; el personal y el plano no.`, { undoable: true, tone: "warn" });
  return null;
}

export async function purgeOrg(api: Api, org: { id: string; slug: string; name: string }, typed: string): Promise<string | null> {
  const r = await api.command({ command: "org_delete", id: org.id, confirmSlug: typed });
  if (!r.ok) return r.message;
  notify(`«${org.name}» se borró para siempre y quedó registrado en la auditoría.`, { undoable: true, tone: "warn" });
  return null;
}

/** Restaura un registro eliminado definitivamente (versión del historial). */
export async function restoreDeleted(api: Api, item: { versionId: number; title: string }): Promise<string | null> {
  const r = await api.command<{ ok: boolean; error?: string }>({ command: "history_restore", versionId: item.versionId, side: "before", reason: "Restaurado desde la papelera" });
  if (!r.ok) return r.message;
  if (!r.result.ok) return "No se pudo restaurar: el registro cambió.";
  notify(`«${item.title}» se restauró desde Eliminados definitivamente.`);
  return null;
}
