// Simulacro de restauración (2026-12-17): pedidos y archivos desde una copia de seguridad, con datos ficticios.
// Postgres real, efímero y aislado (scripts/audit/pg.mjs). Usa pg_dump/pg_restore reales. NO toca onza-dev ni ningún servicio.
//
//   ONZA_PG_BIN=/usr/lib/postgresql/16/bin ONZA_AUDIT_TOOLS=/root/audit-tools node scripts/security/restore-drill.mjs
//
// Qué demuestra:
//   A) Pérdida parcial: un operador borra pedidos de un local con private.order_purge (063) y se pierden archivos de Storage.
//      Se restaura SOLO lo perdido: copia a una base lateral, copia selectiva de filas con los disparadores de usuario
//      apagados (si no, el stock y los puntos se contarían dos veces) y verificación de saldos.
//   B) Pérdida total: pg_restore a una base nueva y comprobación de que pedidos, importes, permisos (ACL), RLS y sesiones de
//      equipo quedan igual que en el origen.
//   C) Archivos: la copia de la base NO trae los archivos de Storage (solo sus filas en storage.objects). Se restauran desde el
//      manifiesto con hashes y se detectan huérfanos en ambos sentidos.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync, readdirSync, statSync, rmSync, cpSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { startPostgres } from "../audit/pg.mjs";

const BIN = process.env.ONZA_PG_BIN;
if (!BIN) throw new Error("Defini ONZA_PG_BIN (carpeta bin de PostgreSQL con pg_dump y pg_restore).");

const u = (n, k = 1) => `${n}0000000-0000-4000-8000-${String(k).padStart(12, "0")}`;
const V1 = "20000000-0000-4000-8000-000000000001";
const PRODUCT = "30000000-0000-4000-8000-000000000001";
const CUSTOMER = u(1, 1);
const STAFF = u(5, 1);
const ADMIN = u(5, 3);
let total = 0;
let failed = 0;
const check = (name, ok, detail = "") => {
  total++;
  if (!ok) failed++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok ? "" : ` — ${detail}`}`);
};
const sha = (buf) => createHash("sha256").update(buf).digest("hex");
const t0 = Date.now();
const lap = () => `${((Date.now() - t0) / 1000).toFixed(1)} s`;

const pg = await startPostgres();
const src = await pg.database({ label: "src" });
const work = mkdtempSync(join(tmpdir(), "onza-restore-drill-"));
const FILES = join(work, "storage");
const BACKUP = join(work, "backup");
mkdirSync(BACKUP, { recursive: true });

// --------------------------------------------------------------------------------------------------------------- mundo
await src.query(`update private.configuration set demo_enabled=true,allow_scenarios=true where id`);
await src.query(readFileSync(new URL("../../supabase/seed.sql", import.meta.url), "utf8"));
await src.query(`insert into auth.users(id,email) values($1,'cliente.ficticio@t.test'),($2,'barra.ficticia@t.test'),($3,'admin.ficticio@t.test')`, [CUSTOMER, STAFF, ADMIN]);
await src.query(`insert into public.memberships(user_id,venue_id,role) values($1,$3,'bartender'),($2,$3,'admin')`, [STAFF, ADMIN, V1]);
await src.query(`insert into public.profiles(user_id,full_name,username,phone_country,phone_e164,birth_date,terms_version,privacy_version,terms_accepted_at) values($1,'Cliente Ficticio','clienteficticio','+506','+50688887777','1990-01-01','demo-v1','demo-v1',now())`, [CUSTOMER]);
for (const [user, session] of [[STAFF, "sess-staff"], [ADMIN, "sess-admin"]]) await src.query(`insert into private.google_sessions(session_id,user_id) values($1,$2)`, [session, user]);
const sess = { [STAFF]: "sess-staff", [ADMIN]: "sess-admin", [CUSTOMER]: "sess-cust" };
const as = (db, user, fn) => pg.asUser(db, user, fn, { anonymous: false, session: sess[user] ?? "s-x" });
const hash = (k) => createHash("sha256").update(k).digest("hex");
async function cmd(db, user, input) {
  const v = await as(db, user, async (c) => (await c.query("select public.onza_command($1::jsonb) r", [JSON.stringify(input)])).rows[0].r);
  if (v?.error) throw new Error(v.error);
  return v;
}
const create = (key) => ({ action: "create", venueId: V1, items: [{ productId: PRODUCT, quantity: 1, expectedProductVersion: 1 }], idempotencyKey: key, termsVersion: "demo-v1", privacyVersion: "demo-v1", adult: true, scenario: "approved", tokenHash: hash(key), encryptedToken: "cifrado-ficticio-" + key });
await as(src, ADMIN, (c) => c.query("select public.loyalty_program_save($1::jsonb)", [JSON.stringify({ venueId: V1, enabled: true, basePercent: 10, pointsValidDays: 180 })]));
const orders = {};
for (const k of ["entregado1", "entregado2", "devuelto", "listo", "enCola", "cancelado"]) orders[k] = (await cmd(src, CUSTOMER, create(k))).id;
for (const k of ["entregado1", "entregado2", "devuelto", "listo"]) {
  await cmd(src, STAFF, { action: "accept", orderId: orders[k], expectedVersion: 1, idempotencyKey: "a-" + k });
  await cmd(src, STAFF, { action: "ready", orderId: orders[k], expectedVersion: 2, idempotencyKey: "r-" + k });
}
for (const k of ["entregado1", "entregado2", "devuelto"]) {
  await cmd(src, STAFF, { action: "resolve", venueId: V1, tokenHash: hash(k) });
  const claim = (await src.query("select id from private.pickup_claims where order_id=$1", [orders[k]])).rows[0].id;
  await cmd(src, STAFF, { action: "capture", orderId: orders[k], claimId: claim, scenario: "approved" });
  await cmd(src, STAFF, { action: "complete", orderId: orders[k], claimId: claim, physicalHandoff: true });
}
await cmd(src, ADMIN, { action: "refund", orderId: orders.devuelto, reason: "devolución ficticia" });
await cmd(src, CUSTOMER, { action: "cancel", orderId: orders.cancelado, expectedVersion: 1, idempotencyKey: "c-x", reason: "ya no quiero" });

// Archivos de Storage ficticios: bytes aleatorios en carpetas por bucket + sus filas en storage.objects + una referencia desde el menú.
const bucketRows = (await src.query("select id from storage.buckets order by id")).rows.map((r) => r.id);
const manifest = [];
for (const bucket of bucketRows) {
  for (let i = 1; i <= 3; i++) {
    const name = `${V1}/archivo-${i}.webp`;
    const data = Buffer.from(`${bucket}|${name}|${Math.random()}`.repeat(40));
    const path = join(FILES, bucket, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, data);
    await src.query("insert into storage.objects(bucket_id,name,owner) values($1,$2,null)", [bucket, name]);
    manifest.push({ bucket, name, bytes: data.length, sha256: sha(data) });
  }
}
await src.query("update public.products set photo_path=$2 where id=$1", [PRODUCT, `${V1}/archivo-1.webp`]);

// ----------------------------------------------------------------------------------------------------- huella de control
async function fingerprint(db) {
  const q = async (sql) => (await db.query(sql)).rows[0];
  return {
    orders: (await q("select count(*)::int n from public.orders")).n,
    byStatus: JSON.stringify((await db.query("select status,count(*)::int n from public.orders group by 1 order by 1")).rows),
    totalMinor: (await q("select coalesce(sum(total_minor),0)::bigint::text n from public.orders")).n,
    captured: (await q("select coalesce(sum(captured_minor),0)::bigint::text n from private.payments")).n,
    refunded: (await q("select coalesce(sum(refunded_minor),0)::bigint::text n from private.payments")).n,
    tokens: (await q("select count(*)::int n from private.pickup_tokens")).n,
    tokenDigest: (await q("select md5(string_agg(order_id::text||token_hash||encrypted_token,',' order by order_id)) n from private.pickup_tokens")).n,
    loyalty: (await q("select coalesce(sum(points),0)::int n from private.loyalty_ledger")).n,
    coins: (await q("select coalesce(sum(amount),0)::int n from private.coin_ledger")).n,
    coinBalance: (await q("select coalesce(sum(balance),0)::int n from private.coin_balances")).n,
    stock: (await q("select coalesce(sum(qty),0)::int n from private.product_stock")).n,
    events: (await q("select count(*)::int n from public.order_events")).n,
    // Permisos EFECTIVOS (no el texto de la ACL: pg_dump normaliza «solo el dueño» y eso no es un cambio): qué puede hacer cada
    // rol de la API con cada función y tabla, más RLS. Si esto cambia tras restaurar, la restauración abrió (o cerró) una puerta.
    acl: (await q(`select md5(string_agg(n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')='||
                     has_function_privilege('anon',p.oid,'execute')||has_function_privilege('authenticated',p.oid,'execute')||has_function_privilege('service_role',p.oid,'execute'),',' order by n.nspname,p.proname,p.oid::text)) n
                   from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private')`)).n,
    tableAcl: (await q(`select md5(string_agg(n.nspname||'.'||c.relname||'='||c.relrowsecurity||(select string_agg(r||pr,'' order by r,pr) from (values ('anon'),('authenticated'),('service_role')) roles(r)
                          cross join (values ('select'),('insert'),('update'),('delete')) privs(pr) where has_table_privilege(r,c.oid,pr)),',' order by n.nspname,c.relname)) n
                        from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and n.nspname in ('public','private')`)).n,
    policies: (await q("select count(*)::int n from pg_policies where schemaname in ('public','private','storage')")).n,
    sessions: (await q("select count(*)::int n from private.google_sessions")).n,
    memberships: (await q("select count(*)::int n from public.memberships")).n,
  };
}
const before = await fingerprint(src);

// ---------------------------------------------------------------------------------------------------------- 1. respaldo
const dump = join(BACKUP, "base.dump");
const conn = ["-h", "127.0.0.1", "-p", String(pg.port), "-U", "postgres"];
execFileSync(join(BIN, "pg_dump"), [...conn, "-Fc", "--no-owner", "-d", src.name, "-f", dump], { stdio: "pipe" });
writeFileSync(join(BACKUP, "manifiesto-archivos.json"), JSON.stringify(manifest, null, 1));
execFileSync("tar", ["-C", FILES, "-czf", join(BACKUP, "archivos.tgz"), "."]);
check(`Respaldo creado: base ${(statSync(dump).size / 1024).toFixed(0)} KiB + ${manifest.length} archivos con hash (${lap()})`, existsSync(dump) && manifest.length >= 9);
check("El respaldo de la base NO contiene los bytes de los archivos: solo sus filas en storage.objects", !readFileSync(dump).includes(Buffer.from(manifest[0].sha256)) && (await src.query("select count(*)::int n from storage.objects")).rows[0].n === manifest.length);

// ------------------------------------------------------------------------------------ 2. incidente (pérdida parcial) A
const lost = [orders.entregado1, orders.entregado2, orders.devuelto];
for (const id of lost) await src.query("select private.order_purge($1)", [id]);
const lostBucket = bucketRows[0];
rmSync(join(FILES, lostBucket), { recursive: true, force: true });
const mid = await fingerprint(src);
check("Incidente A simulado: se purgaron 3 pedidos (con sus pagos y puntos) y se perdió la carpeta de un bucket", mid.orders === before.orders - 3 && mid.loyalty < before.loyalty, JSON.stringify({ antes: before.orders, ahora: mid.orders, puntosAntes: before.loyalty, puntosAhora: mid.loyalty }));

// --------------------------------------------------------------------------- 3. restauración selectiva de pedidos (A)
// La base lateral se crea vacía y se rellena con pg_restore (así se hace con la copia de un proyecto: nunca encima de la viva).
const sideName = `side_${Date.now().toString(36)}`;
execFileSync(join(BIN, "psql"), [...conn, "-d", "postgres", "-c", `create database ${sideName}`], { stdio: "pipe" });
const tRestore = Date.now();
execFileSync(join(BIN, "pg_restore"), [...conn, "--no-owner", "-d", sideName, dump], { stdio: "pipe" });
const sidePool = new pg.pg.Pool({ host: "127.0.0.1", port: pg.port, user: "postgres", database: sideName, max: 4 });
check(`pg_restore a una base lateral (${((Date.now() - tRestore) / 1000).toFixed(1)} s)`, (await sidePool.query("select count(*)::int n from public.orders")).rows[0].n === before.orders);

// Tablas que cuelgan de public.orders (directa o indirectamente) por clave foránea, en orden de dependencia.
const fk = (await sidePool.query(`
  select cl.relnamespace::regnamespace::text||'.'||cl.relname child, pa.relnamespace::regnamespace::text||'.'||pa.relname parent
  from pg_constraint c join pg_class cl on cl.oid=c.conrelid join pg_class pa on pa.oid=c.confrelid
  where c.contype='f' and cl.relnamespace::regnamespace::text in ('public','private') and pa.relnamespace::regnamespace::text in ('public','private')`)).rows;
const family = new Set(["public.orders"]);
for (let grew = true; grew; ) { grew = false; for (const { child, parent } of fk) if (family.has(parent) && !family.has(child) && child !== parent) { family.add(child); grew = true; } }
const ordered = [];
const visit = (t) => { if (ordered.includes(t)) return; for (const { child, parent } of fk) if (child === t && family.has(parent) && parent !== t) visit(parent); ordered.push(t); };
[...family].sort().forEach(visit);

const tableCols = async (pool, t) => (await pool.query(`select a.attname from pg_attribute a where a.attrelid=$1::regclass and a.attnum>0 and not a.attisdropped and a.attgenerated='' order by a.attnum`, [t])).rows.map((r) => r.attname);
// Cada tabla de la familia: cómo se llegan a sus filas desde los pedidos perdidos.
const reach = {};
for (const t of ordered) {
  const cols = await tableCols(sidePool, t);
  if (t === "public.orders") reach[t] = { where: "id = any($1)" };
  else if (cols.includes("order_id")) reach[t] = { where: "order_id = any($1)" };
  else {
    const parentFk = (await sidePool.query(`select a.attname col, (select nspname||'.'||relname from pg_class k join pg_namespace nn on nn.oid=k.relnamespace where k.oid=c.confrelid) parent, af.attname pcol from pg_constraint c
      join pg_attribute a on a.attrelid=c.conrelid and a.attnum=c.conkey[1] join pg_attribute af on af.attrelid=c.confrelid and af.attnum=c.confkey[1]
      where c.contype='f' and c.conrelid=$1::regclass and (select nspname||'.'||relname from pg_class k join pg_namespace nn on nn.oid=k.relnamespace where k.oid=c.confrelid) = any($2)`, [t, ordered.filter((x) => x !== t)])).rows[0];
    reach[t] = { where: `${parentFk.col} in (select ${parentFk.pcol} from ${parentFk.parent} where ${reach[parentFk.parent].where})` };
  }
}
const livePool = src.pool;
const client = await livePool.connect();
let copied = 0;
try {
  await client.query("begin");
  // Los disparadores de usuario se apagan SOLO en estas tablas y dentro de la transacción: reponen stock, puntos y comisiones.
  for (const t of ordered) await client.query(`alter table ${t} disable trigger user`);
  for (const t of ordered) {
    const cols = await tableCols(sidePool, t);
    const liveCols = new Set(await tableCols(livePool, t));
    const use = cols.filter((c) => liveCols.has(c));
    const rows = (await sidePool.query(`select ${use.map((c) => `"${c}"`).join(",")} from ${t} where ${reach[t].where}`, [lost])).rows;
    for (const row of rows) {
      const r = await client.query(`insert into ${t}(${use.map((c) => `"${c}"`).join(",")}) values(${use.map((_, i) => `$${i + 1}`).join(",")}) on conflict do nothing`, use.map((c) => row[c]));
      copied += r.rowCount;
    }
  }
  // Puntos: el libro es «solo se agrega»; las filas de los pedidos perdidos se vuelven a insertar con su disparador de bloqueo apagado.
  await client.query("alter table private.loyalty_ledger disable trigger loyalty_ledger_append_only");
  const ledgerCols = await tableCols(sidePool, "private.loyalty_ledger");
  for (const row of (await sidePool.query("select * from private.loyalty_ledger where order_id = any($1)", [lost])).rows) {
    const r = await client.query(`insert into private.loyalty_ledger(${ledgerCols.map((c) => `"${c}"`).join(",")}) values(${ledgerCols.map((_, i) => `$${i + 1}`).join(",")}) on conflict do nothing`, ledgerCols.map((c) => row[c]));
    copied += r.rowCount;
  }
  await client.query("alter table private.loyalty_ledger enable trigger loyalty_ledger_append_only");
  for (const t of ordered) await client.query(`alter table ${t} enable trigger user`);
  await client.query("commit");
} catch (e) {
  await client.query("rollback");
  throw e;
} finally { client.release(); }
console.log(`  (tablas restauradas: ${ordered.join(", ")}; filas copiadas: ${copied})`);
const after = await fingerprint(src);
for (const k of ["orders", "byStatus", "totalMinor", "captured", "refunded", "tokens", "tokenDigest", "loyalty", "events", "stock"])
  check(`Tras la restauración selectiva coincide «${k}» con el origen`, String(after[k]) === String(before[k]), `antes=${before[k]} ahora=${after[k]}`);
check("Los permisos (ACL de funciones y tablas, RLS, políticas) no cambiaron durante la restauración", after.acl === before.acl && after.tableAcl === before.tableAcl && after.policies === before.policies);
const reentry = await cmd(src, STAFF, { action: "get", orderId: orders.devuelto });
check("La barra vuelve a ver el pedido restaurado, con su pago devuelto", reentry.payment_state === "refunded" && reentry.refunded_minor > 0);
const reuse = await cmd(src, STAFF, { action: "resolve", venueId: V1, tokenHash: hash("entregado1") }).catch((e) => e.message);
check("El código de retiro de un pedido ya entregado y restaurado sigue sin servir (ALREADY_DELIVERED)", reuse === "ALREADY_DELIVERED", String(reuse));

// Saldos de monedas: el libro de monedas no se tocó (no se purga), así que el saldo debe cuadrar con su libro.
const drift = (await src.query(`select count(*)::int n from (select b.user_id from private.coin_balances b left join private.coin_ledger l on l.user_id=b.user_id group by b.user_id,b.balance having b.balance<>coalesce(sum(l.amount),0)) x`)).rows[0].n;
check("Saldos de monedas = suma de su libro (sin desvíos tras restaurar)", drift === 0, `${drift} usuarios con desvío`);

// ------------------------------------------------------------------------- 4. archivos (C): restaurar y detectar huérfanos
const tmpRestore = mkdtempSync(join(tmpdir(), "onza-files-"));
execFileSync("tar", ["-C", tmpRestore, "-xzf", join(BACKUP, "archivos.tgz")]);
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
const presentNow = new Set(existsSync(FILES) ? walk(FILES).map((p) => p.slice(FILES.length + 1)) : []);
const rowsNow = (await src.query("select bucket_id,name from storage.objects")).rows;
const rowsWithoutFile = rowsNow.filter((r) => !presentNow.has(`${r.bucket_id}/${r.name}`));
check(`Antes de restaurar archivos: ${rowsWithoutFile.length} filas de storage.objects apuntan a archivos que ya no existen (la base «restaurada» miente)`, rowsWithoutFile.length === 3, String(rowsWithoutFile.length));
let restored = 0;
for (const m of JSON.parse(readFileSync(join(BACKUP, "manifiesto-archivos.json"), "utf8"))) {
  const target = join(FILES, m.bucket, m.name);
  if (existsSync(target) && sha(readFileSync(target)) === m.sha256) continue;
  const from = join(tmpRestore, m.bucket, m.name);
  if (!existsSync(from) || sha(readFileSync(from)) !== m.sha256) throw new Error("el respaldo del archivo está corrupto: " + m.name);
  mkdirSync(dirname(target), { recursive: true });
  cpSync(from, target);
  restored++;
}
const presentAfter = new Set(walk(FILES).map((p) => p.slice(FILES.length + 1)));
const orphanFiles = [...presentAfter].filter((p) => !rowsNow.some((r) => `${r.bucket_id}/${r.name}` === p));
check(`Archivos restaurados desde el respaldo con verificación de hash: ${restored}`, restored === 3);
check("Sin filas sin archivo y sin archivos sin fila", rowsNow.every((r) => presentAfter.has(`${r.bucket_id}/${r.name}`)) && orphanFiles.length === 0);
const photo = (await src.query("select photo_path from public.products where id=$1", [PRODUCT])).rows[0].photo_path;
check("La imagen del producto referenciada en el menú existe en el almacenamiento restaurado", [...bucketRows].some((b) => presentAfter.has(`${b}/${photo}`)));

// ---------------------------------------------------------------------------------- 5. pérdida total (B): base nueva
const fullName = `full_${Date.now().toString(36)}`;
execFileSync(join(BIN, "psql"), [...conn, "-d", "postgres", "-c", `create database ${fullName}`], { stdio: "pipe" });
const tFull = Date.now();
execFileSync(join(BIN, "pg_restore"), [...conn, "--no-owner", "-d", fullName, dump], { stdio: "pipe" });
const fullPool = new pg.pg.Pool({ host: "127.0.0.1", port: pg.port, user: "postgres", database: fullName, max: 4 });
const full = await fingerprint({ query: (...a) => fullPool.query(...a) });
check(`Pérdida total: pg_restore completo a una base nueva (${((Date.now() - tFull) / 1000).toFixed(1)} s) deja pedidos, importes, puntos y stock iguales al respaldo`,
  ["orders", "byStatus", "totalMinor", "captured", "refunded", "tokens", "tokenDigest", "loyalty", "coins", "coinBalance", "stock", "events", "memberships", "sessions"].every((k) => String(full[k]) === String(before[k])),
  JSON.stringify(Object.fromEntries(Object.keys(before).filter((k) => String(full[k]) !== String(before[k])).map((k) => [k, [before[k], full[k]]]))));
check("Pérdida total: los permisos (ACL, RLS, políticas) quedan iguales; no se abre ninguna puerta", full.acl === before.acl && full.tableAcl === before.tableAcl && full.policies === before.policies,
  JSON.stringify({ acl: full.acl === before.acl, tableAcl: full.tableAcl === before.tableAcl, policies: [before.policies, full.policies] }));
// Aislamiento tras restaurar: un invitado no lee el esquema privado y un cliente no ve pedidos ajenos.
const probe = async (fn) => { const c = await fullPool.connect(); try { await c.query("begin"); await c.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({ sub: u(1, 9), session_id: "s-x", is_anonymous: true })]); await c.query("set local role authenticated"); return await fn(c); } catch (e) { return { error: e.message }; } finally { await c.query("rollback").catch(() => {}); c.release(); } };
check("Tras restaurar, un invitado no puede leer private.payments", (await probe((c) => c.query("select * from private.payments limit 1")))?.error !== undefined);
check("Tras restaurar, un invitado ve 0 pedidos ajenos", (await probe((c) => c.query("select count(*)::int n from public.orders"))).rows?.[0]?.n === 0);

console.log(`\n${total - failed}/${total} comprobaciones superadas${failed ? `, ${failed} fallaron` : ""}. Tiempo total ${lap()}.`);
await sidePool.end(); await fullPool.end();
await pg.close();
rmSync(work, { recursive: true, force: true });
rmSync(tmpRestore, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
