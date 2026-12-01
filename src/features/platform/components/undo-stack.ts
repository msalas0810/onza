"use client";
import { useSyncExternalStore } from "react";

/**
 * Pila de deshacer/rehacer del panel, por pestaña (sessionStorage). Cada entrada guarda las versiones del historial que dejó UNA
 * acción; deshacer restaura sus valores anteriores y rehacer los posteriores, siempre por el servidor (con conflicto si alguien
 * cambió el registro después). Si el almacenamiento no está disponible, la pila vive en memoria.
 */
export type Cmd = Record<string, unknown>;
/**
 * Una entrada se revierte de una de dos formas: restaurando versiones del historial (cambios y borrados de configuración), o con
 * comandos inversos (archivar ↔ desarchivar, cerrar ↔ reabrir…), para acciones cuyos campos de estado el historial no restaura.
 */
export type UndoEntry = { versionIds: number[]; title: string; at: string; inverse?: { undo: Cmd[]; redo: Cmd[] } };
type State = { undo: UndoEntry[]; redo: UndoEntry[] };
const KEY = "onza.admin.history.v1";
const EVENT = "onza:undo-change";
const LIMIT = 30;
const EMPTY: State = { undo: [], redo: [] };
let memory: State = EMPTY;
let cachedRaw: string | null = null;
let cached: State = EMPTY;

function read(): State {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw === cachedRaw) return cached;
    cachedRaw = raw;
    cached = raw ? (JSON.parse(raw) as State) : EMPTY;
    return cached;
  } catch {
    return memory;
  }
}
function write(next: State) {
  memory = next;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* sin almacenamiento: queda en memoria */
  }
  window.dispatchEvent(new Event(EVENT));
}

export function recordAction(versions: { id: number; title: string }[]) {
  if (versions.length === 0) return;
  const s = read();
  const entry: UndoEntry = { versionIds: versions.map((v) => v.id), title: versions.map((v) => v.title).join(", "), at: new Date().toISOString() };
  write({ undo: [...s.undo, entry].slice(-LIMIT), redo: [] });
}
/** Anota una acción que se revierte con comandos (no con versiones). */
export function recordInverse(title: string, undo: Cmd[], redo: Cmd[]) {
  const s = read();
  write({ undo: [...s.undo, { versionIds: [], title, at: new Date().toISOString(), inverse: { undo, redo } }].slice(-LIMIT), redo: [] });
}
export function takeUndo(): UndoEntry | undefined {
  const s = read();
  const entry = s.undo.at(-1);
  if (entry) write({ undo: s.undo.slice(0, -1), redo: s.redo });
  return entry;
}
export function takeRedo(): UndoEntry | undefined {
  const s = read();
  const entry = s.redo.at(-1);
  if (entry) write({ undo: s.undo, redo: s.redo.slice(0, -1) });
  return entry;
}
export function pushUndo(entry: UndoEntry) {
  const s = read();
  write({ undo: [...s.undo, entry].slice(-LIMIT), redo: s.redo });
}
export function pushRedo(entry: UndoEntry) {
  const s = read();
  write({ undo: s.undo, redo: [...s.redo, entry].slice(-LIMIT) });
}

const subscribe = (fn: () => void) => {
  window.addEventListener(EVENT, fn);
  window.addEventListener("storage", fn);
  return () => {
    window.removeEventListener(EVENT, fn);
    window.removeEventListener("storage", fn);
  };
};
export const useUndoState = () => useSyncExternalStore(subscribe, read, () => EMPTY);

/**
 * Aviso persistente del panel: confirma lo que acaba de pasar y, si se puede, ofrece Deshacer. Se queda hasta que se cierra o lo
 * reemplaza otro; nada se pierde en un aviso que desaparece solo.
 */
export type Notice = { id: number; text: string; undoable: boolean; trash: boolean; tone: "ok" | "warn" | "bad"; link?: { href: string; label: string } };
const NOTICE_EVENT = "onza:notice-change";
let notice: Notice | null = null;
let noticeSeq = 0;
export function notify(text: string, opts: { undoable?: boolean; trash?: boolean; tone?: Notice["tone"]; link?: Notice["link"] } = {}) {
  notice = { id: ++noticeSeq, text, undoable: opts.undoable ?? false, trash: opts.trash ?? false, tone: opts.tone ?? "ok", link: opts.link };
  if (typeof window !== "undefined") window.dispatchEvent(new Event(NOTICE_EVENT));
}
export function dismissNotice() {
  notice = null;
  if (typeof window !== "undefined") window.dispatchEvent(new Event(NOTICE_EVENT));
}
const subscribeNotice = (fn: () => void) => {
  window.addEventListener(NOTICE_EVENT, fn);
  return () => window.removeEventListener(NOTICE_EVENT, fn);
};
export const useNotice = () => useSyncExternalStore(subscribeNotice, () => notice, () => null);
