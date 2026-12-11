import { describe, it, expect } from "vitest";
import { actor, command, createInput, database, ids } from "./helpers";
import { asOperator, call, owner } from "./platform-helpers";

/** Onza POS (migración 066): turnos, cuentas, pagos mixtos, anulaciones, cortesías, devoluciones, PIN y aislamiento. */
type Db = Awaited<ReturnType<typeof database>>;
type Check = { id: string; number: number; status: string; totalMinor: number; paidMinor: number; dueMinor: number; taxMinor: number; serviceMinor: number; subtotalMinor: number; discountMinor: number; tipMinor: number; refundedMinor: number; lines: { id: string; productId: string; status: string; quantity: number; grossMinor: number; discountMinor: number; comp: boolean; sentAt: string | null }[]; tenders: { id: string; method: string; amountMinor: number; changeMinor: number; status: string }[] };

const PALOMA = ids.product; // 450000, Sala Norte
const NEGRONI = "30000000-0000-4000-8000-000000000002"; // 550000, Sala Norte
const PATIO_PALOMA = "30000000-0000-4000-8000-000000000007";
let seq = 0;
const key = (p = "k") => `${p}-${++seq}-${Date.now()}`;
const asAdmin = (db: Db) => actor(db, ids.admin, "s-admin", false);
const asBartender = (db: Db) => actor(db, ids.staff, "s-bar", false);

async function setup(db: Db) {
  await asAdmin(db);
  const terminal = await call<{ id: string }>(db, "pos_terminal_save", { venueId: ids.venue, name: "Caja 1" });
  await asBartender(db);
  const session = await call<{ id: string; businessDate: string }>(db, "pos_session_open", { terminalId: terminal.id, openingFloatMinor: 5000000 });
  return { terminal: terminal.id, session: session.id };
}
async function openCheck(db: Db, extra: Record<string, unknown> = {}) {
  return call<Check>(db, "pos_check_open", { venueId: ids.venue, idempotencyKey: key("open"), ...extra });
}
async function add(db: Db, checkId: string, items: Record<string, unknown>[]) {
  return call<Check>(db, "pos_check_add", { checkId, items, idempotencyKey: key("add") });
}
async function pay(db: Db, checkId: string, sessionId: string, tenders: Record<string, unknown>[], k = key("pay")) {
  return call<{ replayed: boolean; check: Check }>(db, "pos_check_pay", { checkId, sessionId, tenders, idempotencyKey: k });
}
const expected = async (db: Db, sessionId: string) => (await call<{ expectedCashMinor: number }>(db, "pos_session_report", { sessionId })).expectedCashMinor;

describe("POS · permisos y aislamiento", () => {
  it("un cliente no abre caja ni ve cuentas; un local ajeno es invisible", async () => {
    const db = await database();
    try {
      const { terminal, session } = await setup(db);
      const check = await openCheck(db);
      await actor(db, ids.customer, "c-1", false);
      await expect(call(db, "pos_session_open", { terminalId: terminal, openingFloatMinor: 0 })).rejects.toThrow(/NOT_FOUND/);
      await expect(call(db, "pos_check_get", { checkId: check.id })).rejects.toThrow(/NOT_FOUND/);
      expect((await db.query("select count(*)::int n from public.pos_checks")).rows[0]).toEqual({ n: 0 });
      await actor(db, ids.customer, "c-anon", true);
      await expect(call(db, "pos_board", { venueId: ids.venue })).rejects.toThrow(/NOT_FOUND/);
      // El administrador de Sala Norte no opera en Patio Central.
      await asAdmin(db);
      await expect(call(db, "pos_board", { venueId: ids.patio })).rejects.toThrow(/NOT_FOUND/);
      await expect(call(db, "pos_terminal_save", { venueId: ids.patio, name: "Intrusa" })).rejects.toThrow(/NOT_FOUND/);
      // Un producto de otro local no entra en la cuenta.
      await asBartender(db);
      await expect(add(db, check.id, [{ productId: PATIO_PALOMA, quantity: 1 }])).rejects.toThrow(/PRODUCT_NOT_FOUND/);
      // Las tablas privadas no se leen directo.
      await expect(db.query("select * from private.pos_tenders")).rejects.toThrow();
      await expect(db.query("insert into public.pos_checks(venue_id,number,business_date,opened_by) values($1,99,current_date,$2)", [ids.venue, ids.staff])).rejects.toThrow();
      expect(session).toBeTruthy();
    } finally { await db.close(); }
  });

  it("la terminal y los ajustes son de gerencia; el bartender vende y cobra", async () => {
    const db = await database();
    try {
      await asBartender(db);
      await expect(call(db, "pos_terminal_save", { venueId: ids.venue, name: "Caja X" })).rejects.toThrow(/NOT_AUTHORIZED/);
      await expect(call(db, "pos_settings_save", { venueId: ids.venue, taxRateBp: 0 })).rejects.toThrow(/NOT_AUTHORIZED/);
      await expect(call(db, "venue_module_set", { venueId: ids.venue, module: "pos", enabled: true })).rejects.toThrow(/NOT_AUTHORIZED/);
      await asAdmin(db);
      expect(await call(db, "venue_module_set", { venueId: ids.venue, module: "pos", enabled: true })).toMatchObject({ enabled: true });
      const board = await call<{ level: number; modules: Record<string, boolean> }>(db, "pos_board", { venueId: ids.venue });
      expect(board).toMatchObject({ level: 4, modules: { pos: true } });
    } finally { await db.close(); }
  });

  it("el Mega Admin opera la caja de cualquier local con su propia cuenta y queda auditado", async () => {
    const db = await database();
    try {
      const op = await asOperator(db);
      const t = await call<{ id: string }>(db, "pos_terminal_save", { venueId: ids.patio, name: "Caja operador" });
      const s = await call<{ id: string }>(db, "pos_session_open", { terminalId: t.id, openingFloatMinor: 0 });
      const c = await call<Check>(db, "pos_check_open", { venueId: ids.patio, idempotencyKey: key("op") });
      await call(db, "pos_check_add", { checkId: c.id, items: [{ productId: PATIO_PALOMA, quantity: 1 }], idempotencyKey: key("opadd") });
      const paid = await call<{ check: Check }>(db, "pos_check_pay", { checkId: c.id, sessionId: s.id, tenders: [{ method: "card_external", amountMinor: 450000, reference: "AUT 123456" }], idempotencyKey: key("oppay") });
      expect(paid.check.status).toBe("paid");
      const audit = await owner<{ action: string; actor_id: string }>(db, "select action,actor_id from public.platform_audit where venue_id=$1 and action like 'pos.%' order by at", [ids.patio]);
      expect(audit.map((a) => a.action)).toEqual(expect.arrayContaining(["pos.terminal_save", "pos.session_open", "pos.check_open", "pos.check_pay"]));
      expect(audit.every((a) => a.actor_id === op)).toBe(true);
    } finally { await db.close(); }
  });
});

describe("POS · turno de caja", () => {
  it("abre con fondo, un solo turno por terminal, y el cierre calcula la diferencia", async () => {
    const db = await database();
    try {
      const { terminal, session } = await setup(db);
      await expect(call(db, "pos_session_open", { terminalId: terminal, openingFloatMinor: 0 })).rejects.toThrow(/SESSION_ALREADY_OPEN/);
      const c = await openCheck(db);
      await add(db, c.id, [{ productId: PALOMA, quantity: 2 }]);
      await pay(db, c.id, session, [{ method: "cash", amountMinor: 900000, tenderedMinor: 1000000 }]);
      expect(await expected(db, session)).toBe(5000000 + 900000);
      // Ingreso y retiro pequeño (debajo del tope) sin autorización.
      await call(db, "pos_cash_move", { sessionId: session, kind: "cash_in", amountMinor: 100000, reason: "Cambio del banco" });
      await call(db, "pos_cash_move", { sessionId: session, kind: "cash_out", amountMinor: 10000, reason: "Hielo" });
      expect(await expected(db, session)).toBe(5990000);
      // Retiro grande: exige gerencia.
      await expect(call(db, "pos_cash_move", { sessionId: session, kind: "cash_out", amountMinor: 2000000, reason: "Depósito" })).rejects.toThrow(/APPROVAL_REQUIRED/);
      // Cierre con faltante dentro de la tolerancia (₡10): sin nota.
      const z = await call<{ status: string; expectedCashMinor: number; countedCashMinor: number; differenceMinor: number; byMethod: Record<string, { amountMinor: number }> }>(db, "pos_session_close", { sessionId: session, countedCashMinor: 5989500 });
      expect(z).toMatchObject({ status: "closed", expectedCashMinor: 5990000, countedCashMinor: 5989500, differenceMinor: -500 });
      expect(z.byMethod.cash.amountMinor).toBe(900000);
      await expect(call(db, "pos_session_close", { sessionId: session, countedCashMinor: 0 })).rejects.toThrow(/SESSION_CLOSED/);
      // Con el turno cerrado no se cobra.
      const c2 = await openCheck(db);
      await add(db, c2.id, [{ productId: PALOMA, quantity: 1 }]);
      await expect(pay(db, c2.id, session, [{ method: "cash", amountMinor: 450000 }])).rejects.toThrow(/SESSION_CLOSED/);
    } finally { await db.close(); }
  });

  it("una diferencia grande exige nota y autorización de gerencia", async () => {
    const db = await database();
    try {
      const { session } = await setup(db);
      await expect(call(db, "pos_session_close", { sessionId: session, countedCashMinor: 4000000 })).rejects.toThrow(/NOTE_REQUIRED/);
      await expect(call(db, "pos_session_close", { sessionId: session, countedCashMinor: 4000000, note: "Faltan billetes" })).rejects.toThrow(/APPROVAL_REQUIRED/);
      await asAdmin(db);
      const z = await call<{ differenceMinor: number }>(db, "pos_session_close", { sessionId: session, countedCashMinor: 4000000, note: "Faltan billetes" });
      expect(z.differenceMinor).toBe(-1000000);
    } finally { await db.close(); }
  });

  it("la jornada que cruza la medianoche pertenece al día en que empezó (corte 06:00)", async () => {
    const db = await database();
    try {
      const r = await owner<{ a: string; b: string; c: string }>(db,
        "select private.pos_business_date('2026-12-12 01:30-06')::text a, private.pos_business_date('2026-12-11 21:00-06')::text b, private.pos_business_date('2026-12-12 06:30-06')::text c");
      expect(r[0]).toEqual({ a: "2026-12-11", b: "2026-12-11", c: "2026-12-12" });
    } finally { await db.close(); }
  });
});

describe("POS · cuenta y cobro", () => {
  it("precio e impuesto salen de la base; servicio sobre la base sin IVA; pago mixto y parcial", async () => {
    const db = await database();
    try {
      const { session } = await setup(db);
      await expect(openCheck(db, { kind: "table" })).rejects.toThrow(/SPOT_REQUIRED/);
      const c = await openCheck(db, { kind: "tab", name: "Ana" });
      await expect(add(db, c.id, [{ productId: PALOMA, quantity: 1, expectedPriceMinor: 1 }])).rejects.toThrow(/PRICE_CHANGED/);
      const after = await add(db, c.id, [{ productId: PALOMA, quantity: 2, expectedPriceMinor: 450000 }]);
      // 900000 con IVA 13 % incluido: base 796460,18 → IVA 103540; servicio 10 % de la base = 79646.
      expect(after).toMatchObject({ subtotalMinor: 900000, taxMinor: 103540, serviceMinor: 79646, totalMinor: 979646, dueMinor: 979646 });
      await expect(pay(db, c.id, session, [{ method: "card_external", amountMinor: 979647 }])).rejects.toThrow(/AMOUNT_EXCEEDS_DUE/);
      // Parcial: tarjeta del datáfono externo.
      const part = await pay(db, c.id, session, [{ method: "card_external", amountMinor: 500000, tipMinor: 50000, reference: "Lote 7" }]);
      expect(part.check).toMatchObject({ status: "open", paidMinor: 500000, dueMinor: 479646, tipMinor: 50000 });
      // Resto mixto: SINPE + efectivo con vuelto.
      await expect(pay(db, c.id, session, [{ method: "sinpe", amountMinor: 100 }])).rejects.toThrow(/REFERENCE_REQUIRED/);
      const done = await pay(db, c.id, session, [{ method: "sinpe", amountMinor: 279646, reference: "SINPE 99881" }, { method: "cash", amountMinor: 200000, tenderedMinor: 500000 }]);
      expect(done.check).toMatchObject({ status: "paid", paidMinor: 979646, dueMinor: 0 });
      expect(done.check.tenders.find((t) => t.method === "cash")?.changeMinor).toBe(300000);
      // El efectivo de la gaveta suma solo lo que quedó (sin el vuelto).
      expect(await expected(db, session)).toBe(5000000 + 200000);
      await expect(pay(db, c.id, session, [{ method: "cash", amountMinor: 1 }])).rejects.toThrow(/CHECK_CLOSED/);
    } finally { await db.close(); }
  });

  it("el mismo cobro repetido con la misma clave no cobra dos veces", async () => {
    const db = await database();
    try {
      const { session } = await setup(db);
      const c = await openCheck(db);
      await add(db, c.id, [{ productId: PALOMA, quantity: 1 }]);
      const k = key("dup");
      const first = await pay(db, c.id, session, [{ method: "cash", amountMinor: 200000 }], k);
      const again = await pay(db, c.id, session, [{ method: "cash", amountMinor: 200000 }], k);
      expect(first.replayed).toBe(false);
      expect(again.replayed).toBe(true);
      expect(again.check.paidMinor).toBe(200000);
      expect((await owner(db, "select count(*)::int n from private.pos_tenders"))[0]).toEqual({ n: 1 });
      expect((await owner(db, "select count(*)::int n from private.cash_movements where kind='sale'"))[0]).toEqual({ n: 1 });
    } finally { await db.close(); }
  });

  it("nunca guarda un número de tarjeta como referencia", async () => {
    const db = await database();
    try {
      const { session } = await setup(db);
      const c = await openCheck(db);
      await add(db, c.id, [{ productId: PALOMA, quantity: 1 }]);
      await expect(pay(db, c.id, session, [{ method: "card_external", amountMinor: 450000, reference: "4111 1111 1111 1111" }])).rejects.toThrow(/CARD_DATA_FORBIDDEN/);
      await expect(pay(db, c.id, session, [{ method: "card_external", amountMinor: 450000, reference: "4111-1111-1111-1111" }])).rejects.toThrow(/CARD_DATA_FORBIDDEN/);
      await expect(pay(db, c.id, session, [{ method: "points", amountMinor: 450000 }])).rejects.toThrow(/METHOD_NOT_AVAILABLE/);
    } finally { await db.close(); }
  });

  it("agregar líneas con la misma clave no las duplica", async () => {
    const db = await database();
    try {
      await setup(db);
      const c = await openCheck(db);
      const k = key("add");
      await call(db, "pos_check_add", { checkId: c.id, items: [{ productId: PALOMA, quantity: 1 }], idempotencyKey: k });
      const again = await call<Check>(db, "pos_check_add", { checkId: c.id, items: [{ productId: PALOMA, quantity: 1 }], idempotencyKey: k });
      expect(again.lines).toHaveLength(1);
    } finally { await db.close(); }
  });
});

describe("POS · inventario compartido con el pedido digital", () => {
  it("la caja y la app descuentan del mismo stock y ninguna vende de más", async () => {
    const db = await database();
    try {
      await setup(db);
      await asAdmin(db);
      await db.query("select public.stock_set($1::jsonb)", [JSON.stringify({ productId: PALOMA, stockQty: 3 })]);
      await asBartender(db);
      const c = await openCheck(db);
      await add(db, c.id, [{ productId: PALOMA, quantity: 2 }]);
      await expect(add(db, c.id, [{ productId: PALOMA, quantity: 2 }])).rejects.toThrow(/OUT_OF_STOCK/);
      // La app vende la última unidad; la caja ya no puede.
      await actor(db, ids.customer, "c-app", false);
      await command(db, createInput("app-ultima", { items: [{ productId: PALOMA, quantity: 1, expectedProductVersion: 1 }] }));
      await asBartender(db);
      await expect(add(db, c.id, [{ productId: PALOMA, quantity: 1 }])).rejects.toThrow(/PRODUCT_UNAVAILABLE|OUT_OF_STOCK/);
      const moves = await owner<{ kind: string; qty_delta: number }>(db, "select kind,qty_delta from private.stock_movements where product_id=$1 order by created_at", [PALOMA]);
      expect(moves.map((m) => m.kind)).toEqual(["initial", "pos_sale", "sale"]);
    } finally { await db.close(); }
  });

  it("anular sin enviar devuelve las unidades; enviada exige gerencia y queda como merma", async () => {
    const db = await database();
    try {
      await setup(db);
      await asAdmin(db);
      await db.query("select public.stock_set($1::jsonb)", [JSON.stringify({ productId: NEGRONI, stockQty: 5 })]);
      await asBartender(db);
      const c = await openCheck(db);
      const a = await add(db, c.id, [{ productId: NEGRONI, quantity: 2 }]);
      await call(db, "pos_line_void", { lineId: a.lines[0].id, reason: "Se equivocó" });
      expect((await owner<{ qty: number }>(db, "select qty from private.product_stock where product_id=$1", [NEGRONI]))[0].qty).toBe(5);
      const b = await add(db, c.id, [{ productId: NEGRONI, quantity: 1 }]);
      await call(db, "pos_check_send", { checkId: c.id });
      const sentLine = b.lines.find((l) => l.status === "active")!;
      await expect(call(db, "pos_line_void", { lineId: sentLine.id, reason: "Cliente cambió" })).rejects.toThrow(/APPROVAL_REQUIRED/);
      await asAdmin(db);
      const v = await call<Check>(db, "pos_line_void", { lineId: sentLine.id, reason: "Cliente cambió" });
      expect(v.totalMinor).toBe(0);
      expect((await owner<{ qty: number }>(db, "select qty from private.product_stock where product_id=$1", [NEGRONI]))[0].qty).toBe(4);
    } finally { await db.close(); }
  });
});

describe("POS · autorizaciones, descuentos y cortesías", () => {
  it("una cortesía la aprueba gerencia con PIN en el terminal del bartender; el PIN errado se cuenta y bloquea", async () => {
    const db = await database();
    try {
      await setup(db);
      await asAdmin(db);
      await expect(call(db, "pos_pin_set", { pin: "1234" })).rejects.toThrow(/PIN_TOO_SIMPLE/);
      await expect(call(db, "pos_pin_set", { pin: "7777" })).rejects.toThrow(/PIN_TOO_SIMPLE/);
      await call(db, "pos_pin_set", { pin: "4826" });
      await asBartender(db);
      const c = await openCheck(db);
      const a = await add(db, c.id, [{ productId: PALOMA, quantity: 1 }, { productId: NEGRONI, quantity: 1 }]);
      const line = a.lines.find((l) => l.productId === PALOMA)!.id;
      expect(a.lines[0].productId).toBe(PALOMA);
      await expect(call(db, "pos_line_comp", { lineId: line, reason: "Cumpleaños" })).rejects.toThrow(/APPROVAL_REQUIRED/);
      const bad = await call<{ error?: string }>(db, "pos_line_comp", { lineId: line, reason: "Cumpleaños", approval: { userId: ids.admin, pin: "0000" } });
      expect(bad.error).toBe("APPROVAL_INVALID");
      expect((await owner<{ failed: number }>(db, "select failed from private.staff_pins where user_id=$1", [ids.admin]))[0].failed).toBe(1);
      const ok = await call<Check>(db, "pos_line_comp", { lineId: line, reason: "Cumpleaños", approval: { userId: ids.admin, pin: "4826" } });
      expect(ok.lines.find((l) => l.id === line)).toMatchObject({ comp: true, discountMinor: 450000 });
      expect(ok.subtotalMinor - ok.lines.reduce((s, l) => s + l.discountMinor, 0)).toBe(550000);
      // Un PIN de alguien sin gerencia no autoriza (el bartender pone su propio PIN).
      await call(db, "pos_pin_set", { pin: "9512" });
      await expect(call(db, "pos_line_comp", { lineId: a.lines[1].id, reason: "x", approval: { userId: ids.staff, pin: "9512" } })).rejects.toThrow(/APPROVER_NOT_AUTHORIZED/);
      // Cinco fallos seguidos bloquean el PIN 15 minutos.
      for (let i = 0; i < 5; i++) await call(db, "pos_line_comp", { lineId: a.lines[1].id, reason: "x", approval: { userId: ids.admin, pin: "1111" } });
      await expect(call(db, "pos_line_comp", { lineId: a.lines[1].id, reason: "x", approval: { userId: ids.admin, pin: "4826" } })).rejects.toThrow(/PIN_LOCKED/);
      const log = await owner<{ action: string }>(db, "select action from public.platform_audit where action='pos.line_comp'");
      expect(log).toHaveLength(1);
    } finally { await db.close(); }
  });

  it("descuento hasta el tope sin autorización; por encima, con gerencia", async () => {
    const db = await database();
    try {
      await setup(db);
      const c = await openCheck(db);
      await add(db, c.id, [{ productId: PALOMA, quantity: 2 }]);
      const ten = await call<Check>(db, "pos_check_discount", { checkId: c.id, kind: "percent", value: 1000, reason: "Cliente frecuente" });
      expect(ten).toMatchObject({ discountMinor: 90000, totalMinor: 810000 });
      await expect(call(db, "pos_check_discount", { checkId: c.id, kind: "percent", value: 5000, reason: "Amigo" })).rejects.toThrow(/APPROVAL_REQUIRED/);
      await expect(call(db, "pos_check_discount", { checkId: c.id, kind: "amount", value: 300000, reason: "Amigo" })).rejects.toThrow(/APPROVAL_REQUIRED/);
      const none = await call<Check>(db, "pos_check_discount", { checkId: c.id, kind: null });
      expect(none.totalMinor).toBe(900000);
    } finally { await db.close(); }
  });
});

describe("POS · mesas, división, transferencia y unión", () => {
  it("una mesa admite una sola cuenta abierta; dividir por producto y unir conservan los montos", async () => {
    const db = await database();
    try {
      const { session } = await setup(db);
      const spot = (await owner<{ id: string }>(db, "insert into public.delivery_spots(venue_id,label) values($1,'Mesa 4') returning id", [ids.venue]))[0].id;
      const spot2 = (await owner<{ id: string }>(db, "insert into public.delivery_spots(venue_id,label) values($1,'Mesa 5') returning id", [ids.venue]))[0].id;
      await asBartender(db);
      const t = await openCheck(db, { kind: "table", spotId: spot, guests: 3 });
      await expect(openCheck(db, { kind: "table", spotId: spot })).rejects.toThrow(/SPOT_OCCUPIED/);
      const full = await add(db, t.id, [{ productId: PALOMA, quantity: 3 }, { productId: NEGRONI, quantity: 1 }]);
      const before = full.totalMinor;
      // Dividir: una Paloma pasa a una cuenta nueva.
      const paloma = full.lines.find((l) => l.quantity === 3)!;
      const moved = await call<{ from: Check; to: Check }>(db, "pos_check_move_lines", { fromCheckId: t.id, lines: [{ lineId: paloma.id, quantity: 1 }], idempotencyKey: key("mv") });
      expect(moved.to.subtotalMinor).toBe(450000);
      expect(moved.from.subtotalMinor + moved.to.subtotalMinor).toBe(full.subtotalMinor);
      // Transferir la mesa a otra.
      await call(db, "pos_check_update", { checkId: t.id, spotId: spot2 });
      await openCheck(db, { kind: "table", spotId: spot });
      // Unir la parte de nuevo: el total vuelve al original.
      const merged = await call<Check>(db, "pos_check_merge", { fromCheckId: moved.to.id, toCheckId: t.id });
      expect(merged.totalMinor).toBe(before);
      // Pagar una parte y luego intentar mover líneas que dejarían lo pagado por encima del total.
      await pay(db, t.id, session, [{ method: "cash", amountMinor: before - 100 }]);
      const all = merged.lines.filter((l) => l.status === "active").map((l) => ({ lineId: l.id }));
      await expect(call(db, "pos_check_move_lines", { fromCheckId: t.id, lines: all, idempotencyKey: key("mv2") })).rejects.toThrow(/WOULD_UNDERPAY_PAID/);
      await expect(call(db, "pos_check_void", { checkId: t.id, reason: "x" })).rejects.toThrow(/CHECK_HAS_PAYMENTS/);
    } finally { await db.close(); }
  });
});

describe("POS · devoluciones y anulación de cobros", () => {
  it("devolución en efectivo con gerencia: sale de la gaveta, repone stock, no supera lo cobrado y es idempotente", async () => {
    const db = await database();
    try {
      const { session } = await setup(db);
      await asAdmin(db);
      await db.query("select public.stock_set($1::jsonb)", [JSON.stringify({ productId: PALOMA, stockQty: 10 })]);
      await asBartender(db);
      const c = await openCheck(db);
      await add(db, c.id, [{ productId: PALOMA, quantity: 2 }]);
      const paid = await pay(db, c.id, session, [{ method: "cash", amountMinor: 900000 }]);
      const tender = paid.check.tenders[0].id;
      const line = paid.check.lines[0].id;
      await expect(call(db, "pos_refund", { tenderId: tender, amountMinor: 450000, reason: "Bebida mal hecha", sessionId: session, idempotencyKey: key("rf") })).rejects.toThrow(/APPROVAL_REQUIRED/);
      await asAdmin(db);
      const k = key("rf");
      const r = await call<{ replayed: boolean; check: Check }>(db, "pos_refund", { tenderId: tender, amountMinor: 450000, reason: "Bebida mal hecha", sessionId: session, restock: [{ lineId: line, quantity: 1 }], idempotencyKey: k });
      expect(r.check.refundedMinor).toBe(450000);
      const again = await call<{ replayed: boolean }>(db, "pos_refund", { tenderId: tender, amountMinor: 450000, reason: "Bebida mal hecha", sessionId: session, idempotencyKey: k });
      expect(again.replayed).toBe(true);
      await expect(call(db, "pos_refund", { tenderId: tender, amountMinor: 450001, reason: "Otra", sessionId: session, idempotencyKey: key("rf") })).rejects.toThrow(/REFUND_EXCEEDS_PAYMENT/);
      expect(await expected(db, session)).toBe(5000000 + 900000 - 450000);
      expect((await owner<{ qty: number }>(db, "select qty from private.product_stock where product_id=$1", [PALOMA]))[0].qty).toBe(9);
      const report = await call<{ refundsMinor: number; netSalesMinor: number; byMethod: Record<string, { amountMinor: number }> }>(db, "pos_sales_report", { venueId: ids.venue, from: "2000-01-01", to: "2000-01-01" });
      expect(report.refundsMinor).toBe(0);
    } finally { await db.close(); }
  });

  it("anular un cobro mal registrado reabre el saldo y ajusta la gaveta", async () => {
    const db = await database();
    try {
      const { session } = await setup(db);
      const c = await openCheck(db);
      await add(db, c.id, [{ productId: PALOMA, quantity: 2 }]);
      const p = await pay(db, c.id, session, [{ method: "cash", amountMinor: 400000 }]);
      await asAdmin(db);
      const v = await call<Check>(db, "pos_tender_void", { tenderId: p.check.tenders[0].id, reason: "Era SINPE" });
      expect(v).toMatchObject({ paidMinor: 0, dueMinor: 900000 });
      expect(await expected(db, session)).toBe(5000000);
    } finally { await db.close(); }
  });
});

describe("POS · informes", () => {
  it("el informe separa ventas, IVA incluido, servicio, propinas, cortesías y canal digital", async () => {
    const db = await database();
    try {
      const { session } = await setup(db);
      const c = await openCheck(db, { kind: "tab", name: "Luis" });
      await add(db, c.id, [{ productId: PALOMA, quantity: 2 }]);
      const due = (await call<Check>(db, "pos_check_get", { checkId: c.id })).dueMinor;
      await pay(db, c.id, session, [{ method: "card_external", amountMinor: due, tipMinor: 100000 }]);
      const day = (await owner<{ d: string }>(db, "select private.pos_business_date()::text d"))[0].d;
      const r = await call<Record<string, unknown>>(db, "pos_sales_report", { venueId: ids.venue, from: day, to: day });
      expect(r).toMatchObject({ checksPaid: 1, grossMinor: 900000, taxIncludedMinor: 103540, serviceMinor: 79646, tipsMinor: 100000, netSalesMinor: 900000 });
      expect((r.byMethod as Record<string, { amountMinor: number }>).card_external.amountMinor).toBe(979646);
      await actor(db, ids.customer, "c-r", false);
      await expect(call(db, "pos_sales_report", { venueId: ids.venue, from: day, to: day })).rejects.toThrow(/NOT_FOUND/);
      await asAdmin(db);
      const audit = await call<{ action: string }[]>(db, "pos_audit_list", { venueId: ids.venue });
      expect(audit.map((a) => a.action)).toContain("pos.check_pay");
    } finally { await db.close(); }
  });
});
