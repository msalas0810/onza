/**
 * Observaciones de revisión visual del Mega Admin. Son notas de diseño de un operador: no son datos de negocio.
 * Se guardan solo en el navegador de quien revisa (localStorage) y se exportan como texto para pegarlo o descargarlo.
 */
export type ReviewStatus = "pendiente" | "corregido" | "aprobado";

export type Observation = {
  id: string;
  at: string;
  page: string;
  device: string;
  theme: string;
  tag: string;
  component: string | null;
  selector: string;
  snippet: string;
  comment: string;
  status: ReviewStatus;
};

export const STATUS_LABEL: Record<ReviewStatus, string> = { pendiente: "Pendiente", corregido: "Corregido", aprobado: "Aprobado" };
export const STATUS_ORDER: readonly ReviewStatus[] = ["pendiente", "corregido", "aprobado"];
export const STORAGE_KEY = "onza-revision-ui-v1";

/** Quita el hash que añade el empaquetador: `platform-module__Oh_TeW__card` → `platform.module.css › card`. */
export function componentFromClass(className: string): string | null {
  for (const cls of className.split(/\s+/)) {
    const m = /^(.+?)-module__[\w-]+?__(.+)$/.exec(cls);
    if (m) return `${m[1]}.module.css › ${m[2]}`;
  }
  return null;
}

type ElementLike = {
  tagName: string;
  id: string;
  className: unknown;
  textContent: string | null;
  parentElement: ElementLike | null;
  getAttribute(name: string): string | null;
};

/** Ruta corta y legible hasta el elemento (máximo cuatro niveles). */
export function selectorOf(el: ElementLike): string {
  const parts: string[] = [];
  let cur: ElementLike | null = el;
  while (cur && parts.length < 4 && cur.tagName.toLowerCase() !== "html") {
    const tag = cur.tagName.toLowerCase();
    if (cur.id) {
      parts.unshift(`${tag}#${cur.id}`);
      break;
    }
    const cls = typeof cur.className === "string" ? cur.className.split(/\s+/).filter(Boolean)[0] : undefined;
    parts.unshift(cls ? `${tag}.${cls.replace(/platform-module__\w+__/, "")}` : tag);
    cur = cur.parentElement;
  }
  return parts.join(" > ");
}

/** Componente más cercano que tenga clase de módulo CSS. */
export function componentOf(el: ElementLike): string | null {
  let cur: ElementLike | null = el;
  while (cur) {
    const found = componentFromClass(typeof cur.className === "string" ? cur.className : "");
    if (found) return found;
    cur = cur.parentElement;
  }
  return null;
}

export function snippetOf(el: ElementLike): string {
  return (el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
}

export function newId(): string {
  return `obs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Texto para pegar en el chat o en un archivo: agrupado por estado, con página, componente y selector. */
export function exportMarkdown(list: readonly Observation[], meta: { generatedAt: string }): string {
  const lines: string[] = [`# Observaciones de revisión visual (Mega Admin)`, "", `Generado: ${meta.generatedAt}. Total: ${list.length}.`, ""];
  if (list.length === 0) {
    lines.push("Sin observaciones.");
    return lines.join("\n") + "\n";
  }
  for (const status of STATUS_ORDER) {
    const group = list.filter((o) => o.status === status);
    lines.push(`## ${STATUS_LABEL[status]} (${group.length})`, "");
    if (group.length === 0) lines.push("_Ninguna._", "");
    for (const o of group) {
      lines.push(`- **${o.comment || "(sin comentario)"}**`);
      lines.push(`  - Página: \`${o.page}\` · Dispositivo: ${o.device} · Tema: ${o.theme}`);
      lines.push(`  - Componente: ${o.component ?? "no identificado"}`);
      lines.push(`  - Elemento: \`${o.selector}\` (${o.tag})`);
      if (o.snippet) lines.push(`  - Texto del elemento: "${o.snippet}"`);
      lines.push(`  - Id: ${o.id} · ${o.at}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

export function exportJson(list: readonly Observation[], meta: { generatedAt: string }): string {
  return JSON.stringify({ generatedAt: meta.generatedAt, total: list.length, observations: list }, null, 2);
}

type StorageLike = Pick<Storage, "getItem" | "setItem">;

/** Lee las observaciones guardadas. Si el navegador bloquea el almacenamiento, devuelve lista vacía sin romper la página. */
export function loadObservations(storage: StorageLike | null = safeStorage()): Observation[] {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Observation[]).filter(isObservation) : [];
  } catch {
    return [];
  }
}

export function saveObservations(list: readonly Observation[], storage: StorageLike | null = safeStorage()): boolean {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

function isObservation(v: unknown): v is Observation {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  return typeof o.id === "string" && typeof o.comment === "string" && typeof o.page === "string" && STATUS_ORDER.includes(o.status as ReviewStatus);
}

function safeStorage(): StorageLike | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
