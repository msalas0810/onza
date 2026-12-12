import { describe, it, expect } from "vitest";
import { actor, database, ids } from "./helpers";
import { call, owner } from "./platform-helpers";

/** Onza POS · núcleo fiscal (migración 073): consecutivos, clave, estados, notas, contingencia y facturación externa. Sin Hacienda real. */
type Db = Awaited<ReturnType<typeof database>>;
type Doc = { id: string; docType: string; status: string; consecutive: string | null; clave: string | null; situation: number; totalMinor: number; attempts: number; replayed?: boolean; canSubmit: boolean; refDocumentId: string | null };
type Check = { id: string; status: string; totalMinor: number };

const PALOMA = ids.product; // 450000
const NEGRONI = "30000000-0000-4000-8000-000000000002";
const CABYS = "2102101000100"; // 13 dígitos: solo la forma, no se valida contra el catálogo de Hacienda
let seq = 0;
const key = (p = "k") => `${p}-${++seq}-${Date.now()}`;
const asAdmin = (db: Db) => actor(db, ids.admin, "s-admin", false);
const asBartender = (db: Db) => actor(db, ids.staff, "s-bar", false);

async function enable(db: Db, extra: Record<string, unknown> = {}) {
  await asAdmin(db);
  return call(db, "fiscal_settings_save", { venueId: ids.venue, mode: "onza", issuerIdType: "02", issuerId: "3101123456", issuerName: "Bar Onza S.A.", branch: 1, terminalNo: 1, ...extra });
}
/** Una cuenta pagada en efectivo con un producto con CABYS (o sin él). */
async function paidCheck(db: Db, opts: { cabys?: boolean; product?: string } = {}) {
  await asAdmin(db);
  const product = opts.product ?? PALOMA;
  if (opts.cabys !== false) await call(db, "pos_product_codes_save", { productId: product, cabysCode: CABYS });
  const term = (await owner<{ id: string }>(db, "select id from public.pos_terminals where venue_id='" + ids.venue + "' limit 1"))[0]
    ?? (await call<{ id: string }>(db, "pos_terminal_save", { venueId: ids.venue, name: "Caja 1" }));
  await asBartender(db);
  const open = await owner<{ id: string }>(db, `select id from private.cash_sessions where terminal_id='${term.id}' and closed_at is null limit 1`);
  const sessionId = open[0]?.id ?? (await call<{ id: string }>(db, "pos_session_open", { terminalId: term.id, openingFloatMinor: 0 })).id;
  const c = await call<Check>(db, "pos_check_open", { venueId: ids.venue, idempotencyKey: key("open") });
  const added = await call<Check>(db, "pos_check_add", { checkId: c.id, items: [{ productId: product, quantity: 2 }], idempotencyKey: key("add") });
  const paid = await call<{ check: Check }>(db, "pos_check_pay", { checkId: c.id, sessionId, tenders: [{ method: "cash", amountMinor: added.totalMinor }], idempotencyKey: key("pay") });
  return { id: c.id, total: paid.check.totalMinor };
}
const issue = (db: Db, checkId: string, extra: Record<string, unknown> = {}) => call<Doc>(db, "fiscal_issue", { checkId, docType: "tiquete", ...extra });
const worker = (db: Db, id: string, to: string, msg = "") => owner(db, `select private.fiscal_transition('${id}','${to}','${msg}')`);
async function accept(db: Db, id: string) { for (const s of ["signed", "submitted", "accepted"]) await worker(db, id, s); }

describe("fiscal · configuración y permisos", () => {
  it("solo gerencia configura; 'onza' exige datos del emisor; sin configurar o apagado no se emite", async () => {
    const db = await database();
    try {
      await asBartender(db);
      await expect(call(db, "fiscal_settings_save", { venueId: ids.venue, mode: "off" })).rejects.toThrow(/NOT_AUTHORIZED/);
      await asAdmin(db);
      await expect(call(db, "fiscal_settings_save", { venueId: ids.venue, mode: "onza" })).rejects.toThrow(/INVALID_INPUT/);
      await expect(call(db, "fiscal_settings_save", { venueId: ids.venue, mode: "otro" })).rejects.toThrow(/INVALID_INPUT/);
      await expect(call(db, "fiscal_settings_save", { venueId: ids.venue, mode: "onza", issuerIdType: "02", issuerId: "12", issuerName: "X" })).rejects.toThrow(/INVALID_INPUT/);
      expect(await call(db, "fiscal_settings_get", { venueId: ids.venue })).toMatchObject({ mode: "off", providerReady: false });
      const { id } = await paidCheck(db);
      await asBartender(db);
      await expect(issue(db, id)).rejects.toThrow(/FISCAL_DISABLED/);
      const s = await enable(db);
      expect(s).toMatchObject({ mode: "onza", providerReady: false, environment: "sandbox" });
      await actor(db, ids.customer, "c-1", false);
      await expect(call(db, "fiscal_documents_list", { venueId: ids.venue })).rejects.toThrow(/NOT_FOUND/);
      await asAdmin(db);
      await expect(call(db, "fiscal_documents_list", { venueId: ids.patio })).rejects.toThrow(/NOT_FOUND/);
    } finally { await db.close(); }
  });
});

describe("fiscal · emisión", () => {
  it("tiquete: consecutivo de 20 dígitos, clave de 50 que lo contiene, pendiente de firma y NUNCA marcado como enviable; idempotente por cuenta", async () => {
    const db = await database();
    try {
      await enable(db);
      const a = await paidCheck(db);
      await asBartender(db);
      const d = await issue(db, a.id);
      expect(d).toMatchObject({ docType: "tiquete", status: "pending_signature", situation: 1, totalMinor: a.total, canSubmit: false, replayed: false });
      expect(d.consecutive).toBe("00100001" + "04" + "0000000001"); // sucursal 001, terminal 00001, tipo 04, número 1
      expect(d.clave).toMatch(/^506\d{6}0{2}3101123456\d{20}1\d{8}$/);
      expect(d.clave!.slice(21, 41)).toBe(d.consecutive);
      const again = await issue(db, a.id);
      expect(again).toMatchObject({ id: d.id, replayed: true });
      // Otra cuenta: el contador avanza sin huecos ni repeticiones.
      const b = await paidCheck(db);
      const d2 = await issue(db, b.id);
      expect(d2.consecutive).toBe("00100001" + "04" + "0000000002");
      expect((await owner<{ n: number }>(db, "select count(*)::int n from private.fiscal_documents")).at(0)).toEqual({ n: 2 });
    } finally { await db.close(); }
  });

  it("exige cuenta pagada, CABYS en todas las líneas y receptor completo para factura", async () => {
    const db = await database();
    try {
      await enable(db);
      await asBartender(db);
      const open = await call<Check>(db, "pos_check_open", { venueId: ids.venue, idempotencyKey: key("open") });
      await expect(issue(db, open.id)).rejects.toThrow(/CHECK_NOT_PAID/);
      const noCabys = await paidCheck(db, { cabys: false, product: NEGRONI });
      await asBartender(db);
      await expect(issue(db, noCabys.id)).rejects.toThrow(/CABYS_MISSING/);
      expect(await call(db, "fiscal_readiness", { checkId: noCabys.id })).toMatchObject({ ready: false, missingCabys: [{ productId: NEGRONI }] });
      const ok = await paidCheck(db);
      await asBartender(db);
      expect(await call(db, "fiscal_readiness", { checkId: ok.id })).toMatchObject({ ready: true, missingCabys: [] });
      await expect(issue(db, ok.id, { docType: "factura" })).rejects.toThrow(/RECEIVER_REQUIRED/);
      await expect(issue(db, ok.id, { docType: "factura", receiver: { idType: "02", id: "12", name: "X" } })).rejects.toThrow(/RECEIVER_REQUIRED/);
      await expect(issue(db, ok.id, { docType: "factura", receiver: { idType: "02", id: "3101999888", name: "Cliente S.A.", email: "malo" } })).rejects.toThrow(/RECEIVER_REQUIRED/);
      const f = await issue(db, ok.id, { docType: "factura", receiver: { idType: "02", id: "3101999888", name: "Cliente S.A.", email: "cliente@ejemplo.cr" } });
      expect(f).toMatchObject({ docType: "factura", status: "pending_signature", receiverName: "Cliente S.A." });
      expect(f.consecutive!.slice(8, 10)).toBe("01");
      // Los datos del receptor no pasan a la auditoría.
      const [aud] = await owner<{ n: number }>(db, "select count(*)::int n from public.platform_audit where action='fiscal.issue' and details::text like '%3101999888%'");
      expect(aud.n).toBe(0);
    } finally { await db.close(); }
  });

  it("contingencia: los comprobantes nacen en contingencia (situación 2) y se reintentan hacia la cola de firma", async () => {
    const db = await database();
    try {
      await enable(db, { contingency: true });
      const c = await paidCheck(db);
      await asBartender(db);
      const d = await issue(db, c.id);
      expect(d).toMatchObject({ status: "contingency", situation: 2 });
      expect(d.clave!.charAt(41)).toBe("2");
      const r = await call<Doc>(db, "fiscal_retry", { documentId: d.id });
      expect(r).toMatchObject({ status: "pending_signature", attempts: 1 });
      await expect(call(db, "fiscal_retry", { documentId: d.id })).rejects.toThrow(/INVALID_TRANSITION/);
    } finally { await db.close(); }
  });
});

describe("fiscal · estados, rechazos y anulación", () => {
  it("solo el proceso de envío mueve firmado/enviado/aceptado; un rechazo se reintenta hasta 5 veces; ningún RPC público marca 'aceptado'", async () => {
    const db = await database();
    try {
      await enable(db);
      const c = await paidCheck(db);
      await asBartender(db);
      const d = await issue(db, c.id);
      await expect(db.query("select private.fiscal_transition($1,'accepted')", [d.id])).rejects.toThrow(); // privada: no ejecutable por la sesión
      await expect(worker(db, d.id, "accepted")).rejects.toThrow(/INVALID_TRANSITION/); // y además no se salta pasos
      await worker(db, d.id, "signed");
      await worker(db, d.id, "submitted");
      await worker(db, d.id, "rejected", "Esquema inválido");
      let doc = (await call<{ documents: Doc[] }>(db, "fiscal_documents_list", { venueId: ids.venue })).documents[0];
      expect(doc).toMatchObject({ status: "rejected", lastMessage: "Esquema inválido" });
      for (let i = 1; i <= 5; i++) {
        await asBartender(db);
        const r = await call<Doc>(db, "fiscal_retry", { documentId: d.id });
        expect(r.attempts).toBe(i);
        for (const s of ["signed", "submitted", "rejected"]) await worker(db, d.id, s);
      }
      await asBartender(db);
      await expect(call(db, "fiscal_retry", { documentId: d.id })).rejects.toThrow(/RETRY_LIMIT/);
      doc = (await call<{ documents: Doc[] }>(db, "fiscal_documents_list", { venueId: ids.venue })).documents[0];
      expect(doc.status).toBe("rejected");
    } finally { await db.close(); }
  });

  it("anular libera la cuenta para emitir de nuevo; lo firmado, enviado o aceptado no se anula", async () => {
    const db = await database();
    try {
      await enable(db);
      const c = await paidCheck(db);
      await asBartender(db);
      const d = await issue(db, c.id);
      await expect(call(db, "fiscal_cancel", { documentId: d.id, reason: "x" })).rejects.toThrow(/NOT_AUTHORIZED/);
      await asAdmin(db);
      await expect(call(db, "fiscal_cancel", { documentId: d.id })).rejects.toThrow(/INVALID_INPUT/); // el motivo es obligatorio
      expect(await call<Doc>(db, "fiscal_cancel", { documentId: d.id, reason: "Cliente pidió factura" })).toMatchObject({ status: "canceled" });
      const d2 = await issue(db, c.id, { docType: "tiquete" });
      expect(d2.id).not.toBe(d.id);
      expect(d2.consecutive).toBe("00100001" + "04" + "0000000002"); // el número anulado no se reutiliza
      await worker(db, d2.id, "signed");
      await asAdmin(db);
      await expect(call(db, "fiscal_cancel", { documentId: d2.id, reason: "x" })).rejects.toThrow(/DOCUMENT_LOCKED/);
    } finally { await db.close(); }
  });
});

describe("fiscal · notas de crédito y débito", () => {
  it("solo sobre un comprobante aceptado; la suma de créditos no supera el total; idempotentes; el original no se toca", async () => {
    const db = await database();
    try {
      await enable(db);
      const c = await paidCheck(db);
      await asBartender(db);
      const d = await issue(db, c.id);
      await asAdmin(db);
      await expect(call(db, "fiscal_credit_note", { documentId: d.id, reason: "Devolución", idempotencyKey: key("n") })).rejects.toThrow(/DOCUMENT_NOT_ACCEPTED/);
      await accept(db, d.id);
      await asAdmin(db);
      const half = Math.floor(c.total / 2);
      const k1 = key("nc");
      const n1 = await call<Doc>(db, "fiscal_credit_note", { documentId: d.id, reason: "Devolución parcial", amountMinor: half, idempotencyKey: k1 });
      expect(n1).toMatchObject({ docType: "nota_credito", status: "pending_signature", totalMinor: half, refDocumentId: d.id });
      expect(n1.consecutive!.slice(8, 10)).toBe("03");
      expect(await call<Doc>(db, "fiscal_credit_note", { documentId: d.id, reason: "Devolución parcial", amountMinor: half, idempotencyKey: k1 })).toMatchObject({ id: n1.id });
      await expect(call(db, "fiscal_credit_note", { documentId: d.id, reason: "Demasiado", amountMinor: c.total, idempotencyKey: key("nc") })).rejects.toThrow(/CREDIT_EXCEEDS_TOTAL/);
      const rest = await call<Doc>(db, "fiscal_credit_note", { documentId: d.id, reason: "Resto", idempotencyKey: key("nc") }); // sin monto = lo que queda
      expect(rest.totalMinor).toBe(c.total - half);
      await expect(call(db, "fiscal_credit_note", { documentId: d.id, reason: "Ya no hay", amountMinor: 1, idempotencyKey: key("nc") })).rejects.toThrow(/CREDIT_EXCEEDS_TOTAL/);
      const nd = await call<Doc>(db, "fiscal_debit_note", { documentId: d.id, reason: "Diferencia de servicio", amountMinor: 1000, idempotencyKey: key("nd") });
      expect(nd).toMatchObject({ docType: "nota_debito", totalMinor: 1000 });
      expect(nd.consecutive!.slice(8, 10)).toBe("02");
      await expect(call(db, "fiscal_debit_note", { documentId: d.id, reason: "Sin monto", idempotencyKey: key("nd") })).rejects.toThrow(/INVALID_INPUT/);
      // El original sigue aceptado y intacto.
      expect((await owner<{ status: string; total_minor: string }>(db, `select status,total_minor from private.fiscal_documents where id='${d.id}'`))[0]).toMatchObject({ status: "accepted" });
      // Una nota no se anula con otra nota de crédito (no es comprobante de venta).
      await expect(call(db, "fiscal_credit_note", { documentId: n1.id, reason: "x", idempotencyKey: key("nc") })).rejects.toThrow(/NOT_FOUND/);
    } finally { await db.close(); }
  });
});

describe("fiscal · facturación externa sin duplicar", () => {
  it("en modo externo se registra la referencia, Onza no emite y repetir no duplica; cambiar de modo no crea un segundo comprobante", async () => {
    const db = await database();
    try {
      await asAdmin(db);
      await call(db, "fiscal_settings_save", { venueId: ids.venue, mode: "external" });
      const c = await paidCheck(db);
      await asBartender(db);
      await expect(issue(db, c.id)).rejects.toThrow(/FISCAL_EXTERNAL/);
      await expect(call(db, "fiscal_mark_external", { checkId: c.id, reference: "4111-222-333-4444-5555" })).rejects.toThrow(/CARD_DATA_FORBIDDEN/);
      const e = await call<Doc>(db, "fiscal_mark_external", { checkId: c.id, reference: "FE-00045" });
      expect(e).toMatchObject({ docType: "external", status: "external", replayed: false, totalMinor: c.total });
      expect(await call<Doc>(db, "fiscal_mark_external", { checkId: c.id, reference: "FE-00099" })).toMatchObject({ id: e.id, replayed: true });
      await enable(db);
      await asBartender(db);
      expect(await issue(db, c.id)).toMatchObject({ id: e.id, replayed: true }); // ya facturada afuera: no se emite otro
      await asAdmin(db);
      await expect(call(db, "fiscal_cancel", { documentId: e.id, reason: "x" })).rejects.toThrow(/INVALID_TRANSITION/);
      await call(db, "fiscal_settings_save", { venueId: ids.venue, mode: "onza", issuerIdType: "02", issuerId: "3101123456", issuerName: "X" });
      await asBartender(db);
      await expect(call(db, "fiscal_mark_external", { checkId: c.id, reference: "FE-1" })).rejects.toThrow(/FISCAL_NOT_EXTERNAL/);
    } finally { await db.close(); }
  });
});
