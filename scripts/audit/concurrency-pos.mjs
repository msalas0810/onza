// Concurrencia de la CAJA (Onza POS) sobre Postgres 17 REAL y aislado (embedded-postgres), con la cadena de migraciones
// completa (066–075) y datos ficticios. Cada llamada corre en su propia conexión/transacción con la identidad (JWT)
// simulada de un usuario, igual que PostgREST: los bloqueos de fila, los índices únicos y los deadlocks son reales
// (PGlite, que usan las pruebas de tests/db, es de una sola conexión y no puede probar esto).
// No toca onza-dev ni ningún servicio público. Sin cobros reales: solo efectivo y tarjeta externa registrada.
//
// Uso: ONZA_AUDIT_TOOLS=<carpeta con embedded-postgres y pg> node scripts/audit/concurrency-pos.mjs   (ver pg.mjs)
import { readFileSync } from "node:fs";
import { startPostgres } from "./pg.mjs";

const V1 = "20000000-0000-4000-8000-000000000001";
const PALOMA = "30000000-0000-4000-8000-000000000001"; // 450000 céntimos
const user = (k) => `5000000${k}-0000-4000-8000-000000000001`;
const cashiers = [1, 2, 3, 4, 5, 6, 7, 8].map(user);
const admin = user(0);
const staffAll = cashiers;

const only = process.env.ONLY?.split(",");
const want = (n) => !only || only.includes(n);
let total = 0;
let failed = 0;
const check = (name, ok, detail = "") => {
  total++;
  if (!ok) failed++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok ? "" : ` — ${detail}`}`);
};

const pg = await startPostgres();
const world = async (label) => {
  const db = await pg.database({ label });
  await db.query(readFileSync(new URL("../../supabase/seed.sql", import.meta.url), "utf8"));
  const users = [admin, ...staffAll];
  await db.query(`insert into auth.users(id,email) select x,x||'@t.test' from unnest($1::uuid[]) x on conflict do nothing`, [users]);
  // El personal solo opera con una sesión de Google registrada (migración 037): una por usuario, como en el inicio de sesión real.
  await db.query(`insert into private.google_sessions(session_id,user_id) select 'gs-'||x,x from unnest($1::uuid[]) x`, [users]);
  await db.query(`insert into public.memberships(user_id,venue_id,role) select x,$2,'bartender' from unnest($1::uuid[]) x`, [staffAll, V1]);
  await db.query(`insert into public.memberships(user_id,venue_id,role) values($1,$2,'admin')`, [admin, V1]);
  return db;
};

let seq = 0;
const key = (p) => `${p}-${++seq}-concurrency`;
/** Llama a un RPC como `who` y clasifica: { ok, value } | { ok:false, code }. Una conexión por llamada. */
async function call(db, who, rpc, input) {
  try {
    const value = await pg.asUser(db, who, async (c) => (await c.query(`select public.${rpc}($1::jsonb) as r`, [JSON.stringify(input)])).rows[0].r, { session: `gs-${who}` });
    if (value && typeof value === "object" && "error" in value) return { ok: false, code: String(value.error) };
    return { ok: true, value };
  } catch (error) {
    return { ok: false, code: error.code === "40P01" ? "DEADLOCK" : error.code === "40001" ? "SERIALIZATION" : String(error.message).split("\n")[0] };
  }
}
const must = async (db, who, rpc, input) => {
  const r = await call(db, who, rpc, input);
  if (!r.ok) throw new Error(`${rpc}: ${r.code}`);
  return r.value;
};
const n = async (db, sql, params = []) => Number((await db.query(sql, params)).rows[0].n);
const codes = (rs) => JSON.stringify(rs.map((r) => (r.ok ? "ok" : r.code)));

/** Terminal + sesión de caja abierta por el cajero 1, y una cuenta con `qty` palomas. */
async function setup(db, { checks = 1, qty = 2 } = {}) {
  const terminal = await must(db, admin, "pos_terminal_save", { venueId: V1, name: "Caja 1" });
  const session = await must(db, cashiers[0], "pos_session_open", { terminalId: terminal.id, openingFloatMinor: 0 });
  const list = [];
  for (let i = 0; i < checks; i++) {
    const c = await must(db, cashiers[0], "pos_check_open", { venueId: V1, idempotencyKey: key("open") });
    const added = await must(db, cashiers[0], "pos_check_add", { checkId: c.id, items: [{ productId: PALOMA, quantity: qty }], idempotencyKey: key("add") });
    list.push({ id: c.id, total: added.totalMinor });
  }
  return { terminal: terminal.id, session: session.id, checks: list };
}

/** Invariantes del dinero y de la integridad de la caja tras cada escenario. */
async function invariants(db, label) {
  const problems = [];
  const q = async (sql) => (await db.query(sql)).rows;
  const over = await q(`select c.id,c.total_minor,sum(t.amount_minor) paid from public.pos_checks c join private.pos_tenders t on t.check_id=c.id and t.status='captured' group by c.id,c.total_minor having sum(t.amount_minor)>c.total_minor`);
  if (over.length) problems.push(`cobrado de más: ${JSON.stringify(over.slice(0, 3))}`);
  const refunded = await q(`select id from private.pos_tenders where refunded_minor>amount_minor+tip_minor`);
  if (refunded.length) problems.push(`devuelto de más: ${refunded.length}`);
  const dupOpen = await q(`select spot_id,count(*) from public.pos_checks where status='open' and spot_id is not null group by 1 having count(*)>1`);
  if (dupOpen.length) problems.push(`mesa con dos cuentas abiertas: ${JSON.stringify(dupOpen)}`);
  const dupSession = await q(`select terminal_id,count(*) from private.cash_sessions where closed_at is null group by 1 having count(*)>1`);
  if (dupSession.length) problems.push(`terminal con dos sesiones abiertas: ${JSON.stringify(dupSession)}`);
  const paidNoTender = await q(`select c.id from public.pos_checks c where c.status='paid' and not exists(select 1 from private.pos_tenders t where t.check_id=c.id and t.status='captured')`);
  if (paidNoTender.length) problems.push(`cuenta pagada sin cobro: ${paidNoTender.length}`);
  check(`Invariantes (${label}): sin cobros de más, devoluciones de más, mesas ni cajas duplicadas`, problems.length === 0, problems.join(" | "));
}

try {
  /* P1 · Doble clic: la misma clave de idempotencia ×10 */
  if (want("P1")) {
    const db = await world("p1");
    const s = await setup(db);
    const c = s.checks[0];
    const input = { checkId: c.id, sessionId: s.session, tenders: [{ method: "cash", amountMinor: c.total }], idempotencyKey: "p1-dbl-concurrency" };
    const rs = await Promise.all(Array.from({ length: 10 }, () => call(db, cashiers[0], "pos_check_pay", input)));
    check("P1 Cobro ×10 con la misma clave: todas responden bien", rs.every((r) => r.ok), codes(rs));
    check("P1 Un solo cobro capturado por el total", (await n(db, `select count(*) n from private.pos_tenders where check_id=$1 and status='captured'`, [c.id])) === 1 && (await n(db, `select sum(amount_minor) n from private.pos_tenders where check_id=$1`, [c.id])) === c.total);
    await invariants(db, "P1");
    await db.pool.end();
  }

  /* P2 · Dos cajeros cobran la misma cuenta con claves distintas */
  if (want("P2")) {
    const db = await world("p2");
    const s = await setup(db);
    const c = s.checks[0];
    const rs = await Promise.all(
      [cashiers[0], cashiers[1], cashiers[2], cashiers[3]].map((who, i) =>
        call(db, who, "pos_check_pay", { checkId: c.id, sessionId: s.session, tenders: [{ method: "cash", amountMinor: c.total }], idempotencyKey: `p2-${i}-concurrency` }),
      ),
    );
    check("P2 Cuatro cajeros cobran la misma cuenta: exactamente un cobro gana", rs.filter((r) => r.ok).length === 1, codes(rs));
    check("P2 Los demás reciben un conflicto limpio (cuenta cerrada / nada pendiente), no un error interno", rs.filter((r) => !r.ok).every((r) => /CHECK_CLOSED|NOTHING_DUE|CHECK_NOT_OPEN|ALREADY_PAID/.test(r.code)), codes(rs));
    check("P2 Cobrado = total, una sola vez", (await n(db, `select coalesce(sum(amount_minor),0) n from private.pos_tenders where check_id=$1 and status='captured'`, [c.id])) === c.total);
    await invariants(db, "P2");
    await db.pool.end();
  }

  /* P3 · Abrir cuenta en la misma mesa ×10 con claves distintas */
  if (want("P3")) {
    const db = await world("p3");
    const spot = (await db.query(`insert into public.delivery_spots(venue_id,label,position) values($1,'Mesa 1',1) returning id`, [V1])).rows[0].id;
    const rs = await Promise.all(
      Array.from({ length: 10 }, (_, i) => call(db, cashiers[i % 8], "pos_check_open", { venueId: V1, spotId: spot, idempotencyKey: `p3-${i}-concurrency` })),
    );
    check("P3 Diez aperturas simultáneas en una mesa: exactamente una abre", rs.filter((r) => r.ok).length === 1, codes(rs));
    check("P3 Las demás reciben SPOT_OCCUPIED", rs.filter((r) => !r.ok).every((r) => r.code === "SPOT_OCCUPIED"), codes(rs));
    check("P3 Una sola cuenta abierta en la mesa", (await n(db, `select count(*) n from public.pos_checks where spot_id=$1 and status='open'`, [spot])) === 1);
    await invariants(db, "P3");
    await db.pool.end();
  }

  /* P4 · Agregar consumo ×8 con la misma clave (doble toque) */
  if (want("P4")) {
    const db = await world("p4");
    const s = await setup(db, { qty: 1 });
    const c = s.checks[0];
    const input = { checkId: c.id, items: [{ productId: PALOMA, quantity: 1 }], idempotencyKey: "p4-add-concurrency" };
    const rs = await Promise.all(Array.from({ length: 8 }, () => call(db, cashiers[0], "pos_check_add", input)));
    check("P4 Agregar ×8 con la misma clave: todas responden bien", rs.every((r) => r.ok), codes(rs));
    const qtyNow = await n(db, `select coalesce(sum(quantity),0) n from public.pos_check_lines where check_id=$1 and voided_at is null`, [c.id]).catch(() => -1);
    check("P4 Solo una línea agregada además de la inicial (cantidad 2)", qtyNow === 2, `cantidad=${qtyNow}`);
    await invariants(db, "P4");
    await db.pool.end();
  }

  /* P5 · Devoluciones simultáneas sobre un mismo cobro */
  if (want("P5")) {
    const db = await world("p5");
    const s = await setup(db);
    const c = s.checks[0];
    const paid = await must(db, cashiers[0], "pos_check_pay", { checkId: c.id, sessionId: s.session, tenders: [{ method: "cash", amountMinor: c.total }], idempotencyKey: "p5-pay-concurrency" });
    const tender = paid.check.tenders[0].id;
    // El efectivo debe cubrir las devoluciones: la caja tiene el cobro del total.
    const each = Math.floor(c.total * 0.6); // dos devoluciones del 60 % no caben en el 100 %
    const rs = await Promise.all(
      [0, 1, 2, 3].map((i) => call(db, admin, "pos_refund", { tenderId: tender, amountMinor: each, reason: "Prueba de concurrencia", sessionId: s.session, idempotencyKey: `p5-${i}-concurrency` })),
    );
    check("P5 Cuatro devoluciones del 60 % simultáneas: solo una cabe", rs.filter((r) => r.ok).length === 1, codes(rs));
    check("P5 Las demás reciben REFUND_EXCEEDS_PAYMENT", rs.filter((r) => !r.ok).every((r) => /REFUND_EXCEEDS_PAYMENT/.test(r.code)), codes(rs));
    check("P5 Lo devuelto no supera lo cobrado", (await n(db, `select refunded_minor n from private.pos_tenders where id=$1`, [tender])) <= c.total);
    await invariants(db, "P5");
    await db.pool.end();
  }

  /* P6 · Abrir caja en la misma terminal ×6 */
  if (want("P6")) {
    const db = await world("p6");
    const terminal = await must(db, admin, "pos_terminal_save", { venueId: V1, name: "Caja 1" });
    const rs = await Promise.all(
      Array.from({ length: 6 }, (_, i) => call(db, cashiers[i], "pos_session_open", { terminalId: terminal.id, openingFloatMinor: 1000 })),
    );
    check("P6 Seis aperturas de caja simultáneas en la misma terminal: exactamente una", rs.filter((r) => r.ok).length === 1, codes(rs));
    check("P6 Las demás reciben SESSION_ALREADY_OPEN", rs.filter((r) => !r.ok).every((r) => r.code === "SESSION_ALREADY_OPEN"), codes(rs));
    await invariants(db, "P6");
    await db.pool.end();
  }

  /* P7 · Cobros de cuentas distintas en paralelo: ninguna se pisa */
  if (want("P7")) {
    const db = await world("p7");
    const s = await setup(db, { checks: 8 });
    const rs = await Promise.all(
      s.checks.map((c, i) => call(db, cashiers[i % 8], "pos_check_pay", { checkId: c.id, sessionId: s.session, tenders: [{ method: "cash", amountMinor: c.total }], idempotencyKey: `p7-${i}-concurrency` })),
    );
    check("P7 Ocho cuentas distintas cobradas a la vez en una misma caja: las ocho se cobran", rs.every((r) => r.ok), codes(rs));
    const expected = s.checks.reduce((a, c) => a + c.total, 0);
    check("P7 El efectivo esperado de la caja es la suma exacta", (await n(db, `select private.pos_session_expected($1) n`, [s.session])) === expected, "no coincide");
    await invariants(db, "P7");
    await db.pool.end();
  }

  /* P8 · Facturación: emisión simultánea del mismo comprobante y consecutivos distintos */
  if (want("P8")) {
    const db = await world("p8");
    const s = await setup(db, { checks: 6 });
    await must(db, admin, "fiscal_settings_save", { venueId: V1, mode: "onza", issuerIdType: "02", issuerId: "3101123456", issuerName: "Bar Onza S.A.", branch: 1, terminalNo: 1 });
    await must(db, admin, "pos_product_codes_save", { productId: PALOMA, cabysCode: "2102101000100" });
    for (const [i, c] of s.checks.entries()) {
      await must(db, cashiers[0], "pos_check_pay", { checkId: c.id, sessionId: s.session, tenders: [{ method: "cash", amountMinor: c.total }], idempotencyKey: `p8-pay-${i}-concurrency` });
    }
    const same = await Promise.all(Array.from({ length: 6 }, (_, i) => call(db, cashiers[i], "fiscal_issue", { checkId: s.checks[0].id, docType: "tiquete" })));
    check("P8 Seis emisiones simultáneas de la misma cuenta: un solo comprobante", (await n(db, `select count(*) n from private.fiscal_documents where check_id=$1 and doc_type='tiquete'`, [s.checks[0].id])) === 1, codes(same));
    check("P8 Ninguna emisión falla con error interno", same.every((r) => r.ok || /ALREADY|EXISTS|DOCUMENT/.test(r.code)), codes(same));
    const diff = await Promise.all(s.checks.slice(1).map((c, i) => call(db, cashiers[i], "fiscal_issue", { checkId: c.id, docType: "tiquete" })));
    check("P8 Cinco cuentas distintas emitidas a la vez: todas emiten", diff.every((r) => r.ok), codes(diff));
    const dup = await db.query(`select consecutive,count(*) from private.fiscal_documents where consecutive is not null group by 1 having count(*)>1`);
    check("P8 Consecutivos fiscales sin repetir", dup.rowCount === 0 && (await n(db, `select count(distinct consecutive) n from private.fiscal_documents`)) === (await n(db, `select count(*) n from private.fiscal_documents`)), JSON.stringify(dup.rows));
    await invariants(db, "P8");
    await db.pool.end();
  }
} catch (error) {
  failed++;
  console.error(`✗ Error inesperado en el recorrido: ${error.stack ?? error}`);
} finally {
  await pg.close();
}
console.log(`\n${total - failed}/${total} comprobaciones superadas${failed ? `, ${failed} fallaron` : ""}.`);
process.exit(failed ? 1 : 0);
