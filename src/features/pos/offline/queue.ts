/**
 * Cola de comandos de caja para cuando no hay internet. Reglas:
 *  - Solo se encolan comandos idempotentes y sin autorización bancaria: abrir cuenta, agregar, enviar a cocina, editar la cuenta y
 *    cobrar EN EFECTIVO. Una tarjeta, un SINPE o cualquier otro medio necesita al proveedor o al banco y NUNCA se simula offline.
 *  - El servidor sigue siendo la única autoridad: precios, totales, permisos y estado se calculan al reenviar. Lo guardado aquí es
 *    la intención de la persona (qué pidió), no un resultado.
 *  - Cada comando lleva su clave de idempotencia: reenviar tras un corte nunca duplica una línea ni un cobro.
 *  - El orden se respeta (FIFO). Una cuenta abierta sin internet usa un id local («local:…») que se reemplaza por el real cuando
 *    el servidor la crea; si esa apertura falla, los comandos que dependen de ella quedan en conflicto, no se pierden en silencio.
 *  - Un conflicto (precio cambiado, cuenta ya cerrada, producto agotado…) queda a la vista con «Reintentar» y «Descartar».
 */
import type { PosResult } from "../client";

export type QueuedStatus = "pending" | "conflict";
export type QueuedCommand = {
  id: string;
  seq: number;
  idempotencyKey: string;
  body: Record<string, unknown>;
  createdAt: string;
  status: QueuedStatus;
  attempts: number;
  error?: string;
  message?: string;
  /** Si el comando abre una cuenta sin internet: el id local que usan los comandos siguientes. */
  localCheckId?: string;
};

export interface QueueStore {
  all(): Promise<QueuedCommand[]>;
  put(entry: QueuedCommand): Promise<void>;
  remove(id: string): Promise<void>;
}

export const LOCAL_PREFIX = "local:";
export const isLocalId = (v: unknown): v is string => typeof v === "string" && v.startsWith(LOCAL_PREFIX);

/** Comandos que pueden esperar sin internet. Todo lo demás exige conexión. */
const QUEUEABLE = new Set(["check_open", "check_add", "check_send", "check_update", "check_pay"]);
const OFFLINE_TENDER = new Set(["cash"]);

export function queueable(body: Record<string, unknown>): { ok: true } | { ok: false; reason: string } {
  const cmd = body.command;
  if (typeof cmd !== "string" || !QUEUEABLE.has(cmd)) return { ok: false, reason: "Este movimiento necesita conexión." };
  if (typeof body.idempotencyKey !== "string" || body.idempotencyKey.length < 8) return { ok: false, reason: "Falta la clave de idempotencia." };
  if (cmd === "check_pay") {
    const tenders = body.tenders;
    if (!Array.isArray(tenders) || tenders.length === 0) return { ok: false, reason: "Cobro sin medios de pago." };
    if (!tenders.every((t) => t && typeof t === "object" && OFFLINE_TENDER.has(String((t as { method?: unknown }).method)))) {
      return { ok: false, reason: "Sin internet solo se cobra en efectivo. Tarjeta, SINPE y transferencia necesitan conexión." };
    }
  }
  return { ok: true };
}

/** Errores definitivos del servidor: reenviar lo mismo no los arregla. Los demás se reintentan unas veces antes de pasar a conflicto. */
const RETRYABLE = new Set(["CONNECTION_ERROR", "RATE_LIMITED", "UNKNOWN_ERROR", "SERVICE_UNAVAILABLE"]);
export const MAX_ATTEMPTS = 5;

export type QueueEvents = { onChange?: () => void };
export type Sender = (body: Record<string, unknown>) => Promise<PosResult<unknown>>;

export function createOfflineQueue(deps: { store: QueueStore; send: Sender; newId?: () => string; now?: () => Date } & QueueEvents) {
  const newId = deps.newId ?? (() => crypto.randomUUID());
  const now = deps.now ?? (() => new Date());
  const changed = () => deps.onChange?.();
  let flushing: Promise<FlushReport> | null = null;

  const sorted = async () => (await deps.store.all()).sort((a, b) => a.seq - b.seq);

  async function enqueue(body: Record<string, unknown>): Promise<{ ok: true; entry: QueuedCommand; duplicate: boolean } | { ok: false; reason: string }> {
    const q = queueable(body);
    if (!q.ok) return q;
    const list = await sorted();
    const dup = list.find((e) => e.idempotencyKey === body.idempotencyKey);
    if (dup) return { ok: true, entry: dup, duplicate: true };
    const entry: QueuedCommand = {
      id: newId(), seq: (list.at(-1)?.seq ?? 0) + 1, idempotencyKey: String(body.idempotencyKey), body, createdAt: now().toISOString(), status: "pending", attempts: 0,
      ...(body.command === "check_open" ? { localCheckId: `${LOCAL_PREFIX}${newId()}` } : {}),
    };
    await deps.store.put(entry);
    changed();
    return { ok: true, entry, duplicate: false };
  }

  /** Cuenta local a la que apunta el comando (si usa un id local sin resolver). */
  const dependsOn = (e: QueuedCommand): string | null => (isLocalId(e.body.checkId) ? e.body.checkId : null);

  async function flushOnce(): Promise<FlushReport> {
    const report: FlushReport = { sent: 0, conflicts: 0, offline: false, remaining: 0 };
    const list = await sorted();
    const blocked = new Set<string>(); // ids locales cuya apertura quedó en conflicto
    for (const e of list) {
      if (e.status === "conflict") { if (e.localCheckId) blocked.add(e.localCheckId); continue; }
      const dep = dependsOn(e);
      if (dep) {
        // La apertura de la que depende no se envió (conflicto) o no existe: no se puede enviar.
        if (blocked.has(dep) || !list.some((x) => x.localCheckId === dep)) {
          await deps.store.put({ ...e, status: "conflict", error: "DEPENDENCY_FAILED", message: "La cuenta a la que pertenece no se pudo crear. Revisala y volvé a pedirlo." });
          report.conflicts++;
          continue;
        }
        // La apertura existe pero todavía no se pudo enviar (sin internet): se espera, conserva el orden.
        report.offline = true;
        break;
      }
      const r = await deps.send(e.body);
      if (r.ok) {
        if (e.localCheckId) {
          // El id real se escribe en los comandos que esperan esta cuenta: así sobrevive a que se cierre y reabra la pantalla.
          const real = (r.result as { id?: unknown } | null)?.id;
          if (typeof real === "string") {
            for (const x of list) {
              if (x.body.checkId === e.localCheckId) {
                x.body = { ...x.body, checkId: real };
                await deps.store.put(x);
              }
            }
          }
        }
        await deps.store.remove(e.id);
        report.sent++;
        continue;
      }
      if (r.error === "CONNECTION_ERROR") { report.offline = true; break; }
      const attempts = e.attempts + 1;
      if (RETRYABLE.has(r.error) && attempts < MAX_ATTEMPTS) {
        await deps.store.put({ ...e, attempts, error: r.error, message: r.message });
        report.offline = true;
        break;
      }
      await deps.store.put({ ...e, attempts, status: "conflict", error: r.error, message: r.message });
      if (e.localCheckId) blocked.add(e.localCheckId);
      report.conflicts++;
    }
    report.remaining = (await deps.store.all()).length;
    changed();
    return report;
  }

  /** Envía lo pendiente en orden. Si ya hay un envío en curso, espera ese mismo (nunca dos a la vez: evitaría duplicar). */
  function flush(): Promise<FlushReport> {
    flushing ??= flushOnce().finally(() => { flushing = null; });
    return flushing;
  }

  return {
    enqueue, flush,
    list: sorted,
    async counts() {
      const list = await deps.store.all();
      return { pending: list.filter((e) => e.status === "pending").length, conflicts: list.filter((e) => e.status === "conflict").length };
    },
    /** Reintentar un conflicto (por ejemplo, tras corregir el producto o reabrir la cuenta). */
    async retry(id: string) {
      const e = (await deps.store.all()).find((x) => x.id === id);
      if (!e) return false;
      await deps.store.put({ ...e, status: "pending", attempts: 0, error: undefined, message: undefined });
      changed();
      return true;
    },
    /** Descartar (deshacer lo pedido sin internet). Si era una apertura, también se descartan los comandos que dependen de ella. */
    async discard(id: string) {
      const all = await deps.store.all();
      const e = all.find((x) => x.id === id);
      if (!e) return 0;
      const gone = [e, ...(e.localCheckId ? all.filter((x) => x.body.checkId === e.localCheckId) : [])];
      for (const x of gone) await deps.store.remove(x.id);
      changed();
      return gone.length;
    },
  };
}

export type FlushReport = { sent: number; conflicts: number; offline: boolean; remaining: number };

export function memoryStore(): QueueStore & { size(): number } {
  const m = new Map<string, QueuedCommand>();
  return {
    async all() { return [...m.values()].map((e) => structuredClone(e)); },
    async put(e) { m.set(e.id, structuredClone(e)); },
    async remove(id) { m.delete(id); },
    size: () => m.size,
  };
}
