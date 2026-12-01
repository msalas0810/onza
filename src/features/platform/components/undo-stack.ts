"use client";
import { useSyncExternalStore } from "react";

/**
 * Pila de deshacer/rehacer del panel, por pestaña (sessionStorage). Cada entrada guarda las versiones del historial que dejó UNA
 * acción; deshacer restaura sus valores anteriores y rehacer los posteriores, siempre por el servidor (con conflicto si alguien
 * cambió el registro después). Si el almacenamiento no está disponible, la pila vive en memoria.
 */
export type UndoEntry = { versionIds: number[]; title: string; at: string };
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
