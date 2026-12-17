// Revisión defensiva (2026-12): eventos de pago repetidos y entrega doble CON CONCURRENCIA REAL.
// Postgres real, efímero y aislado (ver scripts/audit/pg.mjs; en contenedores como root: ONZA_PG_BIN=/usr/lib/postgresql/16/bin),
// cadena completa de migraciones, pagos MOCK y datos ficticios. Cada intento corre en su propia conexión/transacción con la
// identidad (JWT) simulada, como PostgREST. No toca onza-dev ni ningún servicio remoto.
//
// Uso: ONZA_PG_BIN=/usr/lib/postgresql/16/bin ONZA_AUDIT_TOOLS=/root/audit-tools node scripts/security/review-concurrency.mjs
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { startPostgres } from "../audit/pg.mjs";

const u = (n, k = 1) => `${n}0000000-0000-4000-8000-${String(k).padStart(12, "0")}`;
const V1 = "20000000-0000-4000-8000-000000000001";
const PRODUCT = "30000000-0000-4000-8000-000000000001";
const CUSTOMER = u(1, 1);
const STAFF_A = u(5, 1);
const STAFF_B = u(5, 2);
const ADMIN = u(5, 3);
let total = 0;
let failed = 0;
const check = (name, ok, detail = "") => {
  total++;
  if (!ok) failed++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok ? "" : ` — ${detail}`}`);
};

const pg = await startPostgres();
const db = await pg.database({ label: "rev" });
await db.query(`update private.configuration set demo_enabled=true,allow_scenarios=true where id`);
await db.query(readFileSync(new URL("../../supabase/seed.sql", import.meta.url), "utf8"));
await db.query(`insert into auth.users(id,email) values($1,'cliente.ficticio@t.test'),($2,'barra.a@t.test'),($3,'barra.b@t.test'),($4,'admin@t.test')`, [CUSTOMER, STAFF_A, STAFF_B, ADMIN]);
await db.query(`insert into public.memberships(user_id,venue_id,role) values($1,$4,'bartender'),($2,$4,'bartender'),($3,$4,'admin')`, [STAFF_A, STAFF_B, ADMIN, V1]);
await db.query(`insert into public.profiles(user_id,full_name,username,phone_country,phone_e164,birth_date,terms_version,privacy_version,terms_accepted_at) values($1,'Cliente Ficticio','clienteficticio','+506','+50688887777','1990-01-01','demo-v1','demo-v1',now())`, [CUSTOMER]);
for (const [user, session] of [[STAFF_A, "sess-staff-a"], [STAFF_B, "sess-staff-b"], [ADMIN, "sess-admin-a"]])
  await db.query(`insert into private.google_sessions(session_id,user_id) values($1,$2)`, [session, user]);

const sessionOf = { [STAFF_A]: "sess-staff-a", [STAFF_B]: "sess-staff-b", [ADMIN]: "sess-admin-a", [CUSTOMER]: "sess-cust" };
async function as(user, fn) {
  return pg.asUser(db, user, fn, { anonymous: false, session: sessionOf[user] ?? "s-" + user.slice(-8) });
}
async function cmd(user, input) {
  try {
    const value = await as(user, async (c) => (await c.query("select public.onza_command($1::jsonb) r", [JSON.stringify(input)])).rows[0].r);
    return value?.error ? { ok: false, code: value.error } : { ok: true, value };
  } catch (e) { return { ok: false, code: (e.message ?? "").split("\n")[0] }; }
}
const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const hash = (k) => createHash("sha256").update(k).digest("hex");
const createInput = (key) => ({ action: "create", venueId: V1, items: [{ productId: PRODUCT, quantity: 1, expectedProductVersion: 1 }], idempotencyKey: key, termsVersion: "demo-v1", privacyVersion: "demo-v1", adult: true, scenario: "approved", tokenHash: hash(key), encryptedToken: "test-cipher" });

await as(ADMIN, (c) => c.query("select public.loyalty_program_save($1::jsonb)", [JSON.stringify({ venueId: V1, enabled: true, basePercent: 10, pointsValidDays: 180 })]));

async function readyOrder(key) {
  const o = (await cmd(CUSTOMER, createInput(key))).value;
  await cmd(STAFF_A, { action: "accept", orderId: o.id, expectedVersion: 1, idempotencyKey: "a-" + key });
  await cmd(STAFF_A, { action: "ready", orderId: o.id, expectedVersion: 2, idempotencyKey: "r-" + key });
  await cmd(STAFF_A, { action: "resolve", venueId: V1, tokenHash: hash(key) });
  const claim = await one("select id from private.pickup_claims where order_id=$1", [o.id]);
  return { id: o.id, claimId: claim.id, key };
}
const ledger = async (orderId) => ({
  captureOps: +(await one("select count(*) n from private.payment_operations o join private.payments p on p.id=o.payment_id where p.order_id=$1 and o.type='capture'", [orderId])).n,
  refundOps: +(await one("select count(*) n from private.payment_operations o join private.payments p on p.id=o.payment_id where p.order_id=$1 and o.type='refund'", [orderId])).n,
  delivered: +(await one("select count(*) n from public.order_events where order_id=$1 and type='delivered'", [orderId])).n,
  earn: +(await one("select count(*) n from private.loyalty_ledger where order_id=$1 and kind='earn'", [orderId])).n,
  reversal: +(await one("select count(*) n from private.loyalty_ledger where order_id=$1 and kind='reversal'", [orderId])).n,
  coinEarn: +(await one("select count(*) n from private.coin_ledger where source_id=$1 and kind='earn'", [orderId])).n,
  coinRevoke: +(await one("select count(*) n from private.coin_ledger where source_id=$1 and kind='revoke'", [orderId])).n,
  captured: +(await one("select captured_minor n from private.payments where order_id=$1", [orderId])).n,
  refunded: +(await one("select refunded_minor n from private.payments where order_id=$1", [orderId])).n,
});

// P1 · el mismo «evento de captura» llega 8 veces a la vez
{
  const o = await readyOrder("p1");
  const r = await Promise.all(Array.from({ length: 8 }, () => cmd(STAFF_A, { action: "capture", orderId: o.id, claimId: o.claimId, scenario: "approved" })));
  const l = await ledger(o.id);
  check("P1 Captura ×8 simultáneas: todas responden sin error interno", r.every((x) => x.ok), JSON.stringify(r.filter((x) => !x.ok)));
  check("P1 Una sola operación de captura y un solo monto cobrado", l.captureOps === 1 && l.captured === 450000, JSON.stringify(l));
  check("P1 Puntos de fidelidad acreditados una sola vez", l.earn === 1, JSON.stringify(l));
  // S4 · entrega doble en paralelo (mismo dueño del retiro) y desde la otra sesión
  const d = await Promise.all([
    ...Array.from({ length: 6 }, () => cmd(STAFF_A, { action: "complete", orderId: o.id, claimId: o.claimId, physicalHandoff: true })),
    ...Array.from({ length: 3 }, () => cmd(STAFF_B, { action: "complete", orderId: o.id, claimId: o.claimId, physicalHandoff: true })),
  ]);
  const l2 = await ledger(o.id);
  check("S4 Entrega ×9 simultáneas (6 del dueño del retiro, 3 de otra persona): un solo evento 'delivered'", l2.delivered === 1, JSON.stringify(l2));
  check("S4 La otra persona del equipo recibe CLAIM_OWNED_ELSEWHERE, nunca éxito", d.slice(6).every((x) => !x.ok && x.code.includes("CLAIM_OWNED_ELSEWHERE")), JSON.stringify(d.slice(6).map((x) => x.code ?? "ok")));
  check("S4 Monedas y XP del pedido acreditados una sola vez", l2.coinEarn === 1, JSON.stringify(l2));
  // P2 · reembolso ×8
  const rf = await Promise.all(Array.from({ length: 8 }, () => cmd(ADMIN, { action: "refund", orderId: o.id, reason: "devolución de prueba" })));
  const l3 = await ledger(o.id);
  check("P2 Reembolso ×8 simultáneos: sin errores internos", rf.every((x) => x.ok), JSON.stringify(rf.filter((x) => !x.ok)));
  check("P2 Un solo reembolso por el monto completo", l3.refundOps === 1 && l3.refunded === 450000, JSON.stringify(l3));
  check("P2 Puntos, monedas y XP revertidos una sola vez", l3.reversal === 1 && l3.coinRevoke === 1, JSON.stringify(l3));
}

// P3 · captura con tiempo de espera tras éxito: reintentos y reconciliaciones en paralelo
{
  const o = await readyOrder("p3");
  await cmd(STAFF_A, { action: "capture", orderId: o.id, claimId: o.claimId, scenario: "timeout_after_success" });
  const retry = await Promise.all(Array.from({ length: 5 }, () => cmd(STAFF_A, { action: "capture", orderId: o.id, claimId: o.claimId, scenario: "approved" })));
  check("P3 Reintento de captura tras un timeout: rechazado (PAYMENT_UNCONFIRMED), no cobra a ciegas", retry.every((x) => !x.ok && x.code.includes("PAYMENT_UNCONFIRMED")), JSON.stringify(retry.map((x) => x.code ?? "ok")));
  await Promise.all(Array.from({ length: 6 }, () => cmd(STAFF_A, { action: "reconcile", orderId: o.id, claimId: o.claimId })));
  const l = await ledger(o.id);
  check("P3 Reconciliación ×6: queda cobrado una sola vez, una sola operación", l.captureOps === 1 && l.captured === 450000 && l.earn === 1, JSON.stringify(l));
}

// S4b · dos personas validan el mismo retiro a la vez
{
  const o = (await cmd(CUSTOMER, createInput("s4b"))).value;
  await cmd(STAFF_A, { action: "accept", orderId: o.id, expectedVersion: 1, idempotencyKey: "a-s4b" });
  await cmd(STAFF_A, { action: "ready", orderId: o.id, expectedVersion: 2, idempotencyKey: "r-s4b" });
  const r = await Promise.all([cmd(STAFF_A, { action: "resolve", venueId: V1, tokenHash: hash("s4b") }), cmd(STAFF_B, { action: "resolve", venueId: V1, tokenHash: hash("s4b") }), cmd(ADMIN, { action: "resolve", venueId: V1, tokenHash: hash("s4b") })]);
  const claims = +(await one("select count(*) n from private.pickup_claims where order_id=$1", [o.id])).n;
  check("S4b Tres validaciones simultáneas del mismo código: una sola reclamación activa", claims === 1, `claims=${claims} resultados=${JSON.stringify(r.map((x) => x.code ?? "ok"))}`);
}

// P4 · evento de pago de monedas repetido en paralelo
{
  const pkg = await one("insert into public.coin_packages(code,name,coins,bonus_coins,price_minor,enabled) values('demo_pack','Paquete demo',100,10,100000,true) returning id");
  const p = await one("insert into private.coin_purchases(user_id,package_id,package_code,coins,price_minor,idempotency_key) values($1,$2,'demo_pack',110,100000,'compra-conc-1') returning id", [CUSTOMER, pkg.id]);
  const before = +(await one("select coalesce((select balance from private.coin_balances where user_id=$1),0) n", [CUSTOMER])).n;
  const r = await Promise.all(Array.from({ length: 8 }, (_, i) => db.query("select public.coins_purchase_settle($1,'mockpay',$2) r", [p.id, "evt-" + i]).then((x) => x.rows[0].r, (e) => ({ error: e.message }))));
  const after = +(await one("select balance n from private.coin_balances where user_id=$1", [CUSTOMER])).n;
  const rows = +(await one("select count(*) n from private.coin_ledger where source_id=$1 and kind='purchase'", [p.id])).n;
  check("P4 Evento de pago de monedas ×8 simultáneos (8 referencias distintas): se acreditan 110 una sola vez", after - before === 110 && rows === 1, `delta=${after - before} filas=${rows}`);
  check("P4 Exactamente una respuesta no es repetición", r.filter((x) => x.replayed === false).length === 1, JSON.stringify(r.map((x) => x.replayed ?? x.error)));
}

console.log(`\n${total - failed}/${total} comprobaciones superadas${failed ? `, ${failed} fallaron` : ""}.`);
await pg.close();
process.exit(failed ? 1 : 0);
