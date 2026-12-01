import { beforeEach, describe, expect, it, vi } from "vitest";

// Entorno mínimo de navegador para el módulo de aviso y pila de deshacer.
const store = new Map<string, string>();
vi.stubGlobal("window", { dispatchEvent: () => true, addEventListener: () => undefined, removeEventListener: () => undefined });
vi.stubGlobal("sessionStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
vi.stubGlobal("Event", class { constructor(public type: string) {} });

const { duplicateVenue, purgeVenue, restoreOrgs, restoreVenues, trashOrgs, trashVenues } = await import("../../src/features/platform/components/negocios-actions");
const undoStack = await import("../../src/features/platform/components/undo-stack");

type Body = Record<string, unknown>;
function fakeApi(fail: (b: Body) => string | null = () => null, result: Record<string, unknown> = {}) {
  const calls: Body[] = [];
  return {
    calls,
    api: {
      command: async (body: Body) => {
        calls.push(body);
        const message = fail(body);
        return message ? ({ ok: false, code: "X", message } as const) : ({ ok: true, result } as const);
      },
    } as never,
  };
}
const A = { id: "a0000000-0000-4000-8000-000000000001", name: "Sala Norte" };
const B = { id: "b0000000-0000-4000-8000-000000000002", name: "Picnic" };

beforeEach(() => {
  store.clear();
  undoStack.dismissNotice();
});
const top = () => undoStack.takeUndo()!;

describe("mover a la papelera y restaurar", () => {
  it("«Eliminar» un local lo ARCHIVA (nunca lo borra) y deja el inverso para Deshacer", async () => {
    const { api, calls } = fakeApi();
    const r = await trashVenues(api, [A]);
    expect(r.ok).toBe(true);
    expect(calls).toEqual([{ command: "venue_status", id: A.id, action: "archive", reason: "" }]);
    expect(calls.some((c) => c.command === "venue_delete")).toBe(false);
    const entry = top();
    expect(entry.title).toBe("mover «Sala Norte» a la papelera");
    expect(entry.inverse?.undo).toEqual([{ command: "venue_status", id: A.id, action: "unarchive", reason: "" }]);
    expect(entry.inverse?.redo).toEqual([{ command: "venue_status", id: A.id, action: "archive", reason: "" }]);
  });

  it("en lote anota UNA sola entrada que deshace todos; si uno falla, solo cuenta los hechos y lo dice", async () => {
    const ok = fakeApi();
    await trashVenues(ok.api, [A, B]);
    const entry = top();
    expect(entry.title).toBe("mover 2 locales a la papelera");
    expect(entry.inverse?.undo).toHaveLength(2);

    store.clear();
    const partial = fakeApi((b) => (b.id === B.id ? "No se pudo" : null));
    const r = await trashVenues(partial.api, [A, B]);
    expect(r).toMatchObject({ ok: false, done: [A] });
    expect(top().inverse?.undo).toEqual([{ command: "venue_status", id: A.id, action: "unarchive", reason: "" }]);
  });

  it("si el primero falla no anota nada para deshacer", async () => {
    const { api } = fakeApi(() => "Sin permiso");
    const r = await trashVenues(api, [A]);
    expect(r.ok).toBe(false);
    expect(undoStack.takeUndo()).toBeUndefined();
  });

  it("restaurar un local usa «unarchive» y su inverso lo vuelve a archivar", async () => {
    const { api, calls } = fakeApi();
    await restoreVenues(api, [A]);
    expect(calls[0]).toMatchObject({ command: "venue_status", action: "unarchive" });
    expect(top().inverse?.undo[0]).toMatchObject({ action: "archive" });
  });

  it("empresas: cerrar con motivo y reabrir; el inverso lleva el estado contrario", async () => {
    const { api, calls } = fakeApi();
    await trashOrgs(api, [A]);
    expect(calls[0]).toMatchObject({ command: "org_status", status: "closed" });
    expect(String(calls[0].reason).length).toBeGreaterThanOrEqual(5);
    expect(top().inverse?.undo[0]).toMatchObject({ command: "org_status", status: "active" });
    await restoreOrgs(api, [A]);
    expect(calls[1]).toMatchObject({ status: "active" });
    expect(top().inverse?.undo[0]).toMatchObject({ status: "closed" });
  });
});

describe("duplicar y borrar para siempre", () => {
  it("duplicar crea la copia y Deshacer la manda a la papelera (no la borra)", async () => {
    const { api, calls } = fakeApi(() => null, { venue_id: "c0000000-0000-4000-8000-000000000003", name: "Copia de Sala Norte", slug: "sala-norte-copia", products: 5 });
    const r = await duplicateVenue(api, A);
    expect(r).toMatchObject({ ok: true, copy: { id: "c0000000-0000-4000-8000-000000000003", name: "Copia de Sala Norte" } });
    expect(calls).toEqual([{ command: "venue_duplicate", id: A.id }]);
    const entry = top();
    expect(entry.inverse?.undo).toEqual([{ command: "venue_status", id: "c0000000-0000-4000-8000-000000000003", action: "archive", reason: "" }]);
  });

  it("borrar para siempre manda el enlace escrito al servidor y devuelve su mensaje si lo rechaza", async () => {
    const good = fakeApi();
    expect(await purgeVenue(good.api, { ...A, slug: "sala-norte" }, "sala-norte")).toBeNull();
    expect(good.calls[0]).toEqual({ command: "venue_delete", id: A.id, confirmSlug: "sala-norte" });
    const bad = fakeApi(() => "Tiene pedidos");
    expect(await purgeVenue(bad.api, { ...A, slug: "sala-norte" }, "otro")).toBe("Tiene pedidos");
  });
});
