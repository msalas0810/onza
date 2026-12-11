import { describe, it, expect } from "vitest";
import { actor, database, ids } from "./helpers";
import { call, owner } from "./platform-helpers";

/** Marcas de asistencia y señales de prevención de pérdidas (migración 071). */
type Db = Awaited<ReturnType<typeof database>>;
type Entry = { id: string; userId: string; businessDate: string; minutes: number | null; adjusted: boolean };
let seq = 0;
const key = (p = "k") => `${p}-${++seq}-${Date.now()}`;
const asAdmin = (db: Db) => actor(db, ids.admin, "s-admin", false);
const asBartender = (db: Db) => actor(db, ids.staff, "s-bar", false);

describe("asistencia", () => {
  it("marca entrada y salida una sola vez; la jornada nocturna es la de la entrada; gerencia corrige con motivo", async () => {
    const db = await database();
    try {
      await asBartender(db);
      const e = await call<Entry>(db, "pos_clock", { venueId: ids.venue, action: "in" });
      await expect(call(db, "pos_clock", { venueId: ids.venue, action: "in" })).rejects.toThrow(/ALREADY_CLOCKED_IN/);
      expect((await call<{ open: Entry | null }>(db, "pos_clock_status", { venueId: ids.venue })).open?.id).toBe(e.id);
      // Simula un turno de 21:00 a 03:30 de Costa Rica (03:00 a 09:30 UTC): una sola jornada, la del día de entrada.
      await owner(db, `update private.time_entries set clock_in='2026-12-10 03:00:00+00', business_date='2026-12-09' where id='${e.id}'`);
      await owner(db, `update private.time_entries set clock_out='2026-12-10 09:30:00+00' where id='${e.id}'`);
      await asBartender(db);
      await expect(call(db, "pos_clock", { venueId: ids.venue, action: "out" })).rejects.toThrow(/NOT_CLOCKED_IN/);
      await expect(call(db, "pos_time_adjust", { entryId: e.id, clockOut: "2026-12-10T10:00:00Z", reason: "x" })).rejects.toThrow(/NOT_AUTHORIZED/);

      await asAdmin(db);
      const fixed = await call<Entry>(db, "pos_time_adjust", { entryId: e.id, clockIn: "2026-12-10T03:00:00Z", clockOut: "2026-12-10T10:00:00Z", reason: "Olvidó marcar la salida" });
      expect(fixed).toMatchObject({ businessDate: "2026-12-09", minutes: 420, adjusted: true });
      await expect(call(db, "pos_time_adjust", { entryId: e.id, clockOut: "2026-12-12T10:00:00Z", reason: "turno imposible" })).rejects.toThrow(/INVALID_INPUT/);
      const sheet = await call<{ people: { userId: string; minutes: number; adjusted: number }[] }>(db, "pos_timesheet", { venueId: ids.venue, from: "2026-12-09", to: "2026-12-09" });
      expect(sheet.people).toEqual([expect.objectContaining({ userId: ids.staff, minutes: 420, adjusted: 1 })]);
      const [audit] = await owner<{ n: number }>(db, "select count(*)::int n from public.platform_audit where action='staff.time_adjust' and details->>'reason' is not null");
      expect(audit.n).toBe(1);
      // Otro local y clientes no.
      await expect(call(db, "pos_timesheet", { venueId: ids.patio })).rejects.toThrow(/NOT_FOUND/);
      await actor(db, ids.customer, "c-1", false);
      await expect(call(db, "pos_clock", { venueId: ids.venue, action: "in" })).rejects.toThrow(/NOT_FOUND/);
    } finally { await db.close(); }
  });
});

describe("señales para revisar", () => {
  it("cuenta anulaciones, cortesías y retiros por persona junto a su volumen de ventas", async () => {
    const db = await database();
    try {
      await asAdmin(db);
      const t = await call<{ id: string }>(db, "pos_terminal_save", { venueId: ids.venue, name: "Caja 1" });
      await asBartender(db);
      const s = await call<{ id: string }>(db, "pos_session_open", { terminalId: t.id, openingFloatMinor: 1000000 });
      const c = await call<{ id: string; lines: { id: string; productId: string }[] }>(db, "pos_check_open", { venueId: ids.venue, idempotencyKey: key("open") });
      const withLines = await call<{ id: string; lines: { id: string }[] }>(db, "pos_check_add", { checkId: c.id, items: [{ productId: ids.product, quantity: 1 }, { productId: ids.product, quantity: 1 }], idempotencyKey: key("add") });
      await call(db, "pos_line_void", { lineId: withLines.lines[0].id, reason: "Error de digitación" });
      await call(db, "pos_check_pay", { checkId: c.id, sessionId: s.id, idempotencyKey: key("pay"), tenders: [{ method: "cash", amountMinor: 450000 }] });
      await call(db, "pos_cash_move", { sessionId: s.id, kind: "cash_out", amountMinor: 10000, reason: "Hielo" });
      await asAdmin(db);
      const sig = await call<{ people: { userId: string; salesCount: number; voids: number; voidsMinor: number; cashOuts: number; cashOutsMinor: number }[] }>(db, "pos_loss_signals", { venueId: ids.venue });
      expect(sig.people.find((p) => p.userId === ids.staff)).toMatchObject({ salesCount: 1, voids: 1, voidsMinor: 450000, cashOuts: 1, cashOutsMinor: 10000 });
      await asBartender(db);
      await expect(call(db, "pos_loss_signals", { venueId: ids.venue })).rejects.toThrow(/NOT_AUTHORIZED/);
    } finally { await db.close(); }
  });
});
