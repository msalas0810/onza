"use client";
import { posCommand } from "../client";
import { indexedDbStore } from "./idb-store";
import { createOfflineQueue, queueable, type QueuedCommand } from "./queue";

/** Cola única del navegador: se vacía sola al volver la señal y cada 30 s mientras haya pendientes. */
export type OfflineSnapshot = { pending: number; conflicts: number; syncing: boolean; entries: QueuedCommand[]; lastSyncAt: string | null };
const EMPTY: OfflineSnapshot = { pending: 0, conflicts: 0, syncing: false, entries: [], lastSyncAt: null };

let snapshot = EMPTY;
const listeners = new Set<() => void>();
let queue: ReturnType<typeof createOfflineQueue> | null = null;
let started = false;

const emit = (next: OfflineSnapshot) => { snapshot = next; listeners.forEach((l) => l()); };

async function refresh(extra: Partial<OfflineSnapshot> = {}) {
  if (!queue) return;
  const entries = await queue.list();
  emit({ ...snapshot, ...extra, entries, pending: entries.filter((e) => e.status === "pending").length, conflicts: entries.filter((e) => e.status === "conflict").length });
}

export function getQueue() {
  if (typeof indexedDB === "undefined") return null;
  queue ??= createOfflineQueue({ store: indexedDbStore(), send: (b) => posCommand(b), onChange: () => void refresh() });
  return queue;
}

export async function syncNow() {
  const q = getQueue();
  if (!q) return;
  emit({ ...snapshot, syncing: true });
  try { await q.flush(); } finally { await refresh({ syncing: false, lastSyncAt: new Date().toISOString() }); }
}

export function startOfflineSync() {
  if (started || typeof window === "undefined") return;
  started = true;
  void refresh().then(() => { if (snapshot.pending) void syncNow(); });
  window.addEventListener("online", () => void syncNow());
  window.setInterval(() => { if (snapshot.pending && navigator.onLine && document.visibilityState === "visible") void syncNow(); }, 30000);
}

export const subscribeOffline = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
export const getOfflineSnapshot = () => snapshot;
export const getServerOfflineSnapshot = () => EMPTY;

/** Guarda un comando para enviarlo después. Devuelve el motivo si no se puede esperar (p. ej. tarjeta). */
export async function enqueueOffline(body: Record<string, unknown>): Promise<{ ok: true; pending: number } | { ok: false; reason: string }> {
  const q = getQueue();
  const check = queueable(body);
  if (!q || !check.ok) return { ok: false, reason: check.ok ? "Este navegador no puede guardar movimientos sin internet." : check.reason };
  const r = await q.enqueue(body);
  await refresh();
  return r.ok ? { ok: true, pending: snapshot.pending } : r;
}
export async function retryOffline(id: string) { await getQueue()?.retry(id); await refresh(); void syncNow(); }
export async function discardOffline(id: string) { await getQueue()?.discard(id); await refresh(); }
