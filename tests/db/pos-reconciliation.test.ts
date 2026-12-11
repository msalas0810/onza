import { describe, it, expect } from "vitest";
import { actor, database, ids } from "./helpers";
import { call, owner } from "./platform-helpers";

/** Conciliación de cobros de caja (migración 070): registrado vs. declarado por jornada y método, append-only y auditada. */
type Db = Awaited<ReturnType<typeof database>>;
type Row = { businessDate: string; method: string; recordedMinor: number; declaredMinor: number | null; differenceMinor: number | null; status: string; corrections: number };
let seq = 0;
const key = (p = "k") => `${p}-${++seq}-${Date.now()}`;
const asAdmin = (db: Db) => actor(db, ids.admin, "s-admin", false);
const asBartender = (db: Db) => actor(db, ids.staff, "s-bar", false);

async function sell(db: Db) {
  await asAdmin(db);
  const t = await call<{ id: string }>(db, "pos_terminal_save", { venueId: ids.venue, name: "Caja 1" });
  await asBartender(db);
  const s = await call<{ id: string; businessDate: string }>(db, "pos_session_open", { terminalId: t.id, openingFloatMinor: 0 });
  const c = await call<{ id: string }>(db, "pos_check_open", { venueId: ids.venue, idempotencyKey: key("open") });
  await call(db, "pos_check_add", { checkId: c.id, items: [{ productId: ids.product, quantity: 2 }], idempotencyKey: key("add") });
  const paid = await call<{ check: { tenders: { id: string; method: string }[] } }>(db, "pos_check_pay", { checkId: c.id, sessionId: s.id, idempotencyKey: key("pay"), tenders: [
    { method: "card_external", amountMinor: 500000, tipMinor: 50000, reference: "Lote 12" },
    { method: "sinpe", amountMinor: 400000, reference: "SINPE 98765" },
  ] });
  return { day: s.businessDate, card: paid.check.tenders.find((x) => x.method === "card_external")!.id };
}

describe("POS · conciliación", () => {
  it("pendiente sin declaración; cuadra dentro de la tolerancia; diferencia visible; correcciones append-only", async () => {
    const db = await database();
    try {
      const { day, card } = await sell(db);
      await asAdmin(db);
      let rec = await call<{ rows: Row[] }>(db, "pos_reconciliation", { venueId: ids.venue, from: day, to: day });
      expect(rec.rows.find((r) => r.method === "card_external")).toMatchObject({ recordedMinor: 550000, declaredMinor: null, status: "pending" });
      expect(rec.rows.find((r) => r.method === "sinpe")).toMatchObject({ recordedMinor: 400000, status: "pending" });

      await call(db, "pos_settlement_record", { venueId: ids.venue, businessDate: day, method: "card_external", declaredMinor: 550500, reference: "Cierre 0042" });
      await call(db, "pos_settlement_record", { venueId: ids.venue, businessDate: day, method: "sinpe", declaredMinor: 300000 });
      rec = await call<{ rows: Row[] }>(db, "pos_reconciliation", { venueId: ids.venue, from: day, to: day });
      expect(rec.rows.find((r) => r.method === "card_external")).toMatchObject({ status: "matched", differenceMinor: 500 });
      expect(rec.rows.find((r) => r.method === "sinpe")).toMatchObject({ status: "difference", differenceMinor: -100000 });
      // Corrección: nueva declaración; la anterior queda.
      await call(db, "pos_settlement_record", { venueId: ids.venue, businessDate: day, method: "sinpe", declaredMinor: 400000, note: "Faltaba un SINPE en el estado" });
      rec = await call<{ rows: Row[] }>(db, "pos_reconciliation", { venueId: ids.venue, from: day, to: day });
      expect(rec.rows.find((r) => r.method === "sinpe")).toMatchObject({ status: "matched", corrections: 1 });
      await expect(owner(db, "update private.pos_settlements set declared_minor=0")).rejects.toThrow();

      // Una devolución con tarjeta baja lo registrado de esa jornada.
      await call(db, "pos_refund", { tenderId: card, amountMinor: 100000, reason: "Cobro de más", idempotencyKey: key("ref") });
      rec = await call<{ rows: Row[] }>(db, "pos_reconciliation", { venueId: ids.venue, from: day, to: day });
      expect(rec.rows.find((r) => r.method === "card_external")).toMatchObject({ recordedMinor: 450000, status: "difference" });
      const [audit] = await owner<{ n: number }>(db, "select count(*)::int n from public.platform_audit where action='pos.settlement'");
      expect(audit.n).toBe(3);
    } finally { await db.close(); }
  });

  it("solo gerencia declara; sin datos de tarjeta en la referencia; otro local no", async () => {
    const db = await database();
    try {
      const { day } = await sell(db);
      await asBartender(db);
      await expect(call(db, "pos_settlement_record", { venueId: ids.venue, businessDate: day, method: "sinpe", declaredMinor: 1 })).rejects.toThrow(/NOT_AUTHORIZED/);
      await expect(call(db, "pos_reconciliation", { venueId: ids.venue })).rejects.toThrow(/NOT_AUTHORIZED/);
      await asAdmin(db);
      await expect(call(db, "pos_settlement_record", { venueId: ids.venue, businessDate: day, method: "card_external", declaredMinor: 1, reference: "4111 1111 1111 1111" })).rejects.toThrow(/CARD_DATA_FORBIDDEN/);
      await expect(call(db, "pos_settlement_record", { venueId: ids.patio, businessDate: day, method: "sinpe", declaredMinor: 1 })).rejects.toThrow(/NOT_FOUND/);
      await expect(call(db, "pos_settlement_record", { venueId: ids.venue, businessDate: "2999-01-01", method: "sinpe", declaredMinor: 1 })).rejects.toThrow(/INVALID_INPUT/);
      await expect(call(db, "pos_settlement_record", { venueId: ids.venue, businessDate: day, method: "cash", declaredMinor: 1 })).rejects.toThrow(/INVALID_INPUT/);
    } finally { await db.close(); }
  });
});
