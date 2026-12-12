import { describe, it, expect } from "vitest";
import { createOfflineQueue, isLocalId, memoryStore, queueable, MAX_ATTEMPTS } from "@/features/pos/offline/queue";
import type { PosResult } from "@/features/pos/client";

type Body = Record<string, unknown>;
let n = 0;
const k = (p: string) => `${p}-${++n}-abcdefgh`;
const ok = (result: unknown = {}): PosResult<unknown> => ({ ok: true, result });
const fail = (error: string): PosResult<unknown> => ({ ok: false, error, message: `msg ${error}` });

function harness(handler: (b: Body, calls: Body[]) => PosResult<unknown>) {
  const store = memoryStore();
  const calls: Body[] = [];
  let id = 0;
  const q = createOfflineQueue({ store, send: async (b) => { calls.push(b); return handler(b, calls); }, newId: () => `id-${++id}` });
  return { q, store, calls };
}

describe("cola offline · qué se puede encolar", () => {
  it("solo comandos idempotentes y sin autorización bancaria", () => {
    expect(queueable({ command: "check_add", idempotencyKey: k("a"), checkId: "c" }).ok).toBe(true);
    expect(queueable({ command: "check_open", idempotencyKey: k("a") }).ok).toBe(true);
    expect(queueable({ command: "check_pay", idempotencyKey: k("p"), tenders: [{ method: "cash", amountMinor: 1000 }] }).ok).toBe(true);
    for (const method of ["card_external", "sinpe", "transfer", "voucher", "other"]) {
      expect(queueable({ command: "check_pay", idempotencyKey: k("p"), tenders: [{ method, amountMinor: 1000 }] }).ok).toBe(false);
    }
    // Pago mixto con un solo medio no efectivo: todo el cobro necesita conexión.
    expect(queueable({ command: "check_pay", idempotencyKey: k("p"), tenders: [{ method: "cash" }, { method: "card_external" }] }).ok).toBe(false);
    expect(queueable({ command: "check_pay", idempotencyKey: k("p"), tenders: [] }).ok).toBe(false);
    for (const command of ["check_void", "refund", "session_close", "tender_void", "line_comp", "settings_save"]) {
      expect(queueable({ command, idempotencyKey: k("x") }).ok).toBe(false);
    }
    expect(queueable({ command: "check_add" }).ok).toBe(false); // sin clave de idempotencia
  });
});

describe("cola offline · envío", () => {
  it("manda en orden, deja la cola vacía y no duplica si se vuelve a enviar la misma clave", async () => {
    const h = harness(() => ok());
    const key = k("add");
    await h.q.enqueue({ command: "check_add", checkId: "c1", items: [{ productId: "p", quantity: 1 }], idempotencyKey: key });
    const again = await h.q.enqueue({ command: "check_add", checkId: "c1", items: [{ productId: "p", quantity: 1 }], idempotencyKey: key });
    expect(again).toMatchObject({ ok: true, duplicate: true });
    await h.q.enqueue({ command: "check_send", checkId: "c1", idempotencyKey: k("send") });
    expect(await h.q.counts()).toEqual({ pending: 2, conflicts: 0 });
    const r = await h.q.flush();
    expect(r).toEqual({ sent: 2, conflicts: 0, offline: false, remaining: 0 });
    expect(h.calls.map((c) => c.command)).toEqual(["check_add", "check_send"]);
  });

  it("sin conexión se detiene en el primero, conserva todo y retoma al volver la señal", async () => {
    let online = false;
    const h = harness(() => (online ? ok() : fail("CONNECTION_ERROR")));
    await h.q.enqueue({ command: "check_add", checkId: "c1", idempotencyKey: k("a") });
    await h.q.enqueue({ command: "check_add", checkId: "c1", idempotencyKey: k("b") });
    expect(await h.q.flush()).toMatchObject({ sent: 0, offline: true, remaining: 2 });
    expect(h.calls).toHaveLength(1); // no insiste con el segundo
    online = true;
    expect(await h.q.flush()).toMatchObject({ sent: 2, remaining: 0 });
  });

  it("dos envíos simultáneos comparten el mismo vaciado (nunca se manda dos veces)", async () => {
    const h = harness(() => ok());
    await h.q.enqueue({ command: "check_add", checkId: "c1", idempotencyKey: k("a") });
    const [a, b] = await Promise.all([h.q.flush(), h.q.flush()]);
    expect(a).toBe(b);
    expect(h.calls).toHaveLength(1);
  });

  it("un error definitivo deja el comando en conflicto, a la vista, y sigue con los demás", async () => {
    const h = harness((b) => (b.checkId === "cerrada" ? fail("CHECK_CLOSED") : ok()));
    await h.q.enqueue({ command: "check_add", checkId: "cerrada", idempotencyKey: k("a") });
    await h.q.enqueue({ command: "check_add", checkId: "abierta", idempotencyKey: k("b") });
    expect(await h.q.flush()).toMatchObject({ sent: 1, conflicts: 1, remaining: 1 });
    const [c] = await h.q.list();
    expect(c).toMatchObject({ status: "conflict", error: "CHECK_CLOSED", message: "msg CHECK_CLOSED" });
    // Un conflicto no se reenvía solo.
    await h.q.flush();
    expect(h.calls.filter((x) => x.checkId === "cerrada")).toHaveLength(1);
  });

  it("errores pasajeros se reintentan y tras el máximo pasan a conflicto", async () => {
    const h = harness(() => fail("UNKNOWN_ERROR"));
    await h.q.enqueue({ command: "check_add", checkId: "c1", idempotencyKey: k("a") });
    for (let i = 0; i < MAX_ATTEMPTS - 1; i++) expect(await h.q.flush()).toMatchObject({ offline: true, conflicts: 0 });
    expect(await h.q.flush()).toMatchObject({ conflicts: 1 });
    expect((await h.q.list())[0]).toMatchObject({ status: "conflict", attempts: MAX_ATTEMPTS });
  });

  it("reintentar devuelve el conflicto a pendiente y descartar lo quita (deshacer)", async () => {
    let mode: "bad" | "good" = "bad";
    const h = harness(() => (mode === "bad" ? fail("PRICE_CHANGED") : ok()));
    const e = await h.q.enqueue({ command: "check_add", checkId: "c1", idempotencyKey: k("a") });
    await h.q.flush();
    if (!e.ok) throw new Error("no encolado");
    mode = "good";
    expect(await h.q.retry(e.entry.id)).toBe(true);
    expect(await h.q.flush()).toMatchObject({ sent: 1, remaining: 0 });
    mode = "bad";
    const f = await h.q.enqueue({ command: "check_add", checkId: "c2", idempotencyKey: k("b") });
    if (!f.ok) throw new Error("no encolado");
    expect(await h.q.discard(f.entry.id)).toBe(1);
    expect(await h.q.counts()).toEqual({ pending: 0, conflicts: 0 });
  });
});

describe("cola offline · cuenta abierta sin internet", () => {
  it("el id local se reemplaza por el real en los comandos siguientes y todo se envía en orden", async () => {
    const h = harness((b) => (b.command === "check_open" ? ok({ id: "real-1" }) : ok()));
    const open = await h.q.enqueue({ command: "check_open", venueId: "v", idempotencyKey: k("open") });
    if (!open.ok || !open.entry.localCheckId) throw new Error("falta el id local");
    const local = open.entry.localCheckId;
    expect(isLocalId(local)).toBe(true);
    await h.q.enqueue({ command: "check_add", checkId: local, items: [], idempotencyKey: k("add") });
    await h.q.enqueue({ command: "check_pay", checkId: local, tenders: [{ method: "cash", amountMinor: 1000 }], idempotencyKey: k("pay") });
    expect(await h.q.flush()).toMatchObject({ sent: 3, remaining: 0 });
    expect(h.calls.map((c) => [c.command, c.checkId ?? null])).toEqual([["check_open", null], ["check_add", "real-1"], ["check_pay", "real-1"]]);
  });

  it("si la apertura falla, lo que dependía de ella queda en conflicto (no se pierde ni se manda a otra cuenta)", async () => {
    const h = harness((b) => (b.command === "check_open" ? fail("NOT_AUTHORIZED") : ok()));
    const open = await h.q.enqueue({ command: "check_open", venueId: "v", idempotencyKey: k("open") });
    if (!open.ok) throw new Error();
    await h.q.enqueue({ command: "check_add", checkId: open.entry.localCheckId, idempotencyKey: k("add") });
    expect(await h.q.flush()).toMatchObject({ sent: 0, conflicts: 2, remaining: 2 });
    const list = await h.q.list();
    expect(list.map((e) => e.error)).toEqual(["NOT_AUTHORIZED", "DEPENDENCY_FAILED"]);
    expect(h.calls).toHaveLength(1);
  });

  it("si se corta la señal justo después de abrir, el id real queda guardado y al reabrir la pantalla sigue donde iba", async () => {
    let online = true;
    const store = memoryStore();
    const calls: Body[] = [];
    const send = async (b: Body): Promise<PosResult<unknown>> => { calls.push(b); if (b.command === "check_open") return ok({ id: "real-9" }); return online ? ok() : fail("CONNECTION_ERROR"); };
    let id = 0;
    const q1 = createOfflineQueue({ store, send, newId: () => `i-${++id}` });
    const open = await q1.enqueue({ command: "check_open", venueId: "v", idempotencyKey: k("open") });
    if (!open.ok) throw new Error();
    await q1.enqueue({ command: "check_add", checkId: open.entry.localCheckId, idempotencyKey: k("add") });
    online = false;
    expect(await q1.flush()).toMatchObject({ sent: 1, offline: true, remaining: 1 });
    // «Reiniciar»: una cola nueva sobre el mismo almacenamiento.
    const q2 = createOfflineQueue({ store, send, newId: () => `j-${++id}` });
    online = true;
    expect(await q2.flush()).toMatchObject({ sent: 1, remaining: 0 });
    expect(calls.at(-1)).toMatchObject({ command: "check_add", checkId: "real-9" });
  });

  it("descartar una apertura descarta también lo que dependía de ella", async () => {
    const h = harness(() => fail("CONNECTION_ERROR"));
    const open = await h.q.enqueue({ command: "check_open", venueId: "v", idempotencyKey: k("open") });
    if (!open.ok) throw new Error();
    await h.q.enqueue({ command: "check_add", checkId: open.entry.localCheckId, idempotencyKey: k("a") });
    await h.q.enqueue({ command: "check_add", checkId: "otra", idempotencyKey: k("b") });
    expect(await h.q.discard(open.entry.id)).toBe(2);
    expect((await h.q.list()).map((e) => e.body.checkId)).toEqual(["otra"]);
  });
});
