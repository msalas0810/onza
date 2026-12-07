import { describe, expect, it } from "vitest";
import {
  componentFromClass, exportJson, exportMarkdown, loadObservations, saveObservations, selectorOf, STORAGE_KEY, type Observation,
} from "../../src/features/platform/review/feedback";

const obs = (over: Partial<Observation>): Observation => ({
  id: "obs-1", at: "2026-12-07T10:00:00.000Z", page: "/admin/negocios", device: "Escritorio", theme: "Claro", tag: "button",
  component: "platform.module.css › card", selector: "div > button", snippet: "Eliminar", comment: "El botón es muy grande", status: "pendiente", ...over,
});

describe("observaciones de revisión visual", () => {
  it("quita el hash del módulo CSS y deja el nombre legible del componente", () => {
    expect(componentFromClass("platform-module__Oh_TeW__card")).toBe("platform.module.css › card");
    expect(componentFromClass("btn secondary")).toBeNull();
  });

  it("la exportación agrupa por estado y conserva página, componente y selector", () => {
    const md = exportMarkdown([obs({}), obs({ id: "obs-2", status: "aprobado", comment: "Bien así" })], { generatedAt: "2026-12-07" });
    expect(md).toContain("## Pendiente (1)");
    expect(md).toContain("## Aprobado (1)");
    expect(md).toContain("## Corregido (0)");
    expect(md).toContain("Página: `/admin/negocios`");
    expect(md).toContain("Componente: platform.module.css › card");
    expect(md).toContain("Elemento: `div > button` (button)");
  });

  it("sin observaciones la exportación lo dice y el JSON trae el total", () => {
    expect(exportMarkdown([], { generatedAt: "x" })).toContain("Sin observaciones.");
    expect(JSON.parse(exportJson([obs({})], { generatedAt: "x" })).total).toBe(1);
  });

  it("si el almacenamiento está bloqueado no rompe: lista vacía y guardado falso", () => {
    const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(loadObservations(broken)).toEqual([]);
    expect(saveObservations([obs({})], broken)).toBe(false);
  });

  it("guarda y recupera solo registros válidos", () => {
    const mem = new Map<string, string>();
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    expect(saveObservations([obs({})], storage)).toBe(true);
    expect(mem.get(STORAGE_KEY)).toBeTruthy();
    mem.set(STORAGE_KEY, JSON.stringify([obs({}), { id: "x", status: "raro" }]));
    expect(loadObservations(storage)).toHaveLength(1);
  });

  it("el selector es corto y toma el id cuando existe", () => {
    const parent = { tagName: "MAIN", id: "contenido", className: "", textContent: "", parentElement: null, getAttribute: () => null };
    const el = { tagName: "BUTTON", id: "", className: "btn secondary", textContent: "", parentElement: parent, getAttribute: () => null };
    expect(selectorOf(el)).toBe("main#contenido > button.btn");
  });
});
