// Verifica contra Supabase REAL (onza-dev) que las puertas de la base de datos separan una sesión de Google de cualquier otra.
// Emite sesiones reales con generateLink + verifyOtp (igual que /api/auth/google) y las registra o no según el caso.
// Crea y borra sus propios datos de prueba. Sin contraseñas ni claves en la salida.
// Uso: NEXT_PUBLIC_SUPABASE_URL=… NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=… SUPABASE_SERVICE_ROLE_KEY=… PROJECT_REF=… node scripts/verify-google-gates-live.mjs
import { createClient } from "@supabase/supabase-js";
import { randomUUID, randomBytes } from "node:crypto";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: pub, SUPABASE_SERVICE_ROLE_KEY: sr, PROJECT_REF: ref } = process.env;
if (!url || !pub || !sr || !ref) throw new Error("Faltan variables de entorno");
if (!url.includes(ref)) throw new Error("La URL no coincide con PROJECT_REF");
if (ref !== "ukdjuubekpanizcmppod") throw new Error("Solo corre contra onza-dev");
const OPERATOR = "admin.choliempresas@gmail.com";
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, sr, opts);

let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` (${extra})` : ""}`); if (!ok) failed++; };
const sql = async (query) => {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query }) });
  const body = await res.json();
  if (!res.ok) throw new Error(`SQL: ${JSON.stringify(body).slice(0, 200)}`);
  return body;
};
const sessionIdOf = (token) => JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).session_id;

/** Sesión real de Supabase para un correo; `register` = el backend la registró tras verificar a Google. */
async function session(userId, email, { register }) {
  const link = await admin.auth.admin.generateLink({ type: "magiclink", email });
  const anon = createClient(url, pub, opts);
  const v = await anon.auth.verifyOtp({ token_hash: link.data.properties.hashed_token, type: "magiclink" });
  if (v.error) throw new Error(`verifyOtp: ${v.error.message}`);
  const token = v.data.session.access_token;
  if (register) {
    const r = await admin.rpc("register_google_session", { p_session: sessionIdOf(token), p_user: userId, p_sub: "live-test" });
    if (r.error) throw new Error(`register: ${r.error.message}`);
  }
  return createClient(url, pub, { ...opts, global: { headers: { Authorization: `Bearer ${token}` } } });
}
const created = [];
const makeUser = async (email, password) => {
  const r = await admin.auth.admin.createUser({ email, email_confirm: true, ...(password ? { password } : {}) });
  if (r.error) throw new Error(`createUser: ${r.error.message}`);
  created.push(r.data.user.id);
  return r.data.user.id;
};
const code = (e) => (e?.message ?? "").replace(/\s+/g, " ").slice(0, 60);

const tag = randomBytes(4).toString("hex");
const orgA = randomUUID(), orgB = randomUUID();
try {
  // ---- Mega Admin ----
  const { data: opId } = await admin.rpc("auth_user_id_by_email", { p_email: OPERATOR });
  check("existe la cuenta del operador", typeof opId === "string");
  const op = await session(opId, OPERATOR, { register: true });
  const read = await op.rpc("platform_access", { sensitive: false });
  check("operador con sesión de Google: lectura permitida", !read.error && read.data?.ok === true);
  const sens = await op.rpc("platform_access", { sensitive: true });
  check("operador sin segundo factor: acción sensible exige REAUTH_REQUIRED", /REAUTH_REQUIRED/.test(sens.error?.message ?? ""), code(sens.error));
  const orgs = await op.from("organizations").select("id").limit(1);
  check("operador: lectura de empresas por RLS permitida", !orgs.error);

  const opNoReg = await session(opId, OPERATOR, { register: false });
  const denied = await opNoReg.rpc("platform_access", { sensitive: false });
  check("operador con sesión NO registrada (enlace por correo o contraseña): NOT_FOUND", /NOT_FOUND/.test(denied.error?.message ?? ""), code(denied.error));

  const pwEmail = `pw-${tag}@example.com`, pw = randomBytes(18).toString("base64url");
  await makeUser(pwEmail, pw);
  const pwClient = createClient(url, pub, opts);
  const pwLogin = await pwClient.auth.signInWithPassword({ email: pwEmail, password: pw });
  const pwDenied = await pwClient.rpc("platform_access", { sensitive: false });
  check("cuenta con contraseña (sesión real): NOT_FOUND en Mega Admin", !pwLogin.error && /NOT_FOUND/.test(pwDenied.error?.message ?? ""), code(pwDenied.error));

  const otherId = await makeUser(`otra-${tag}@gmail.com`);
  const other = await session(otherId, `otra-${tag}@gmail.com`, { register: true });
  const otherDenied = await other.rpc("platform_access", { sensitive: false });
  check("otra cuenta de Google (registrada): NOT_FOUND en Mega Admin", /NOT_FOUND/.test(otherDenied.error?.message ?? ""), code(otherDenied.error));

  // ---- Negocios: dos empresas, aislamiento ----
  const ownerA = await makeUser(`dueno-a-${tag}@gmail.com`), ownerB = await makeUser(`dueno-b-${tag}@gmail.com`);
  await sql(`insert into public.organizations(id,name,slug,is_demo) values('${orgA}','Prueba A ${tag}','prueba-a-${tag}',true),('${orgB}','Prueba B ${tag}','prueba-b-${tag}',true);
    insert into public.org_memberships(organization_id,user_id,role) values('${orgA}','${ownerA}','owner'),('${orgB}','${ownerB}','owner')`);
  const a = await session(ownerA, `dueno-a-${tag}@gmail.com`, { register: true });
  const b = await session(ownerB, `dueno-b-${tag}@gmail.com`, { register: true });
  const seenA = (await a.from("organizations").select("id")).data?.map((r) => r.id) ?? [];
  const seenB = (await b.from("organizations").select("id")).data?.map((r) => r.id) ?? [];
  check("negocio A con Google ve solo su empresa", seenA.length === 1 && seenA[0] === orgA);
  check("negocio B con Google ve solo su empresa", seenB.length === 1 && seenB[0] === orgB);
  const crossSummary = await a.rpc("org_summary", { input: { organizationId: orgB, venueId: "", days: 7 } });
  check("negocio A no puede pedir el resumen del negocio B", !!crossSummary.error, code(crossSummary.error));
  const ownSummary = await a.rpc("org_summary", { input: { organizationId: orgA, venueId: "", days: 7 } });
  check("negocio A sí obtiene el resumen de su propia empresa", !ownSummary.error, code(ownSummary.error));
  const crossMembers = (await a.from("org_memberships").select("organization_id")).data ?? [];
  check("negocio A no ve las membresías del negocio B", crossMembers.every((m) => m.organization_id === orgA));
  const aNoReg = await session(ownerA, `dueno-a-${tag}@gmail.com`, { register: false });
  const aNoRegSeen = (await aNoReg.from("organizations").select("id")).data ?? [];
  check("negocio A con sesión NO registrada (contraseña o enlace): no ve ninguna empresa", aNoRegSeen.length === 0);

  // Una sesión NO registrada (contraseña o enlace por correo) tampoco alcanza los RPC de datos de su propia empresa.
  const myNoReg = await aNoReg.rpc("org_my");
  check("negocio A con sesión NO registrada: el panel no le lista ninguna empresa", !myNoReg.error && Array.isArray(myNoReg.data) && myNoReg.data.length === 0, code(myNoReg.error));
  const sumNoReg = await aNoReg.rpc("org_summary", { input: { organizationId: orgA, venueId: "", days: 7 } });
  check("negocio A con sesión NO registrada: el resumen de su empresa responde NOT_FOUND", /NOT_FOUND/.test(sumNoReg.error?.message ?? ""), code(sumNoReg.error));
  const staffNoReg = await aNoReg.rpc("org_staff_list", { p_org: orgA });
  check("negocio A con sesión NO registrada: la lista de personal responde NOT_FOUND", /NOT_FOUND/.test(staffNoReg.error?.message ?? ""), code(staffNoReg.error));
  const invNoReg = await aNoReg.rpc("org_invitation_create", { input: { organizationId: orgA, email: `x-${tag}@gmail.com`, role: "admin", tokenHash: "a".repeat(64), meta: {} } });
  check("negocio A con sesión NO registrada: no puede invitar personal", !!invNoReg.error, code(invNoReg.error));
  const myReg = await a.rpc("org_my");
  check("negocio A con sesión de Google: el panel lista su empresa", Array.isArray(myReg.data) && myReg.data.length === 1 && myReg.data[0].organization_id === orgA);

  // ---- Política de entrada de Negocios (la usa /api/auth/google) ----
  const allowed = async (email) => (await admin.rpc("business_login_allowed", { p_email: email })).data;
  check("negocios: correo con membresía puede entrar", (await allowed(`dueno-a-${tag}@gmail.com`)) === true);
  check("negocios: correo sin membresía ni invitación NO puede entrar", (await allowed(`curioso-${tag}@gmail.com`)) === false);
  const anonCall = await createClient(url, pub, opts).rpc("business_login_allowed", { p_email: `dueno-a-${tag}@gmail.com` });
  check("business_login_allowed no es ejecutable con la clave pública", !!anonCall.error);
  const regCall = await a.rpc("register_google_session", { p_session: "autoregistro-" + tag, p_user: ownerA, p_sub: "x" });
  check("una sesión de la aplicación no puede registrarse a sí misma como Google", !!regCall.error, code(regCall.error));
} catch (error) {
  console.error("✗ error inesperado:", error.message);
  failed++;
} finally {
  try {
    await sql(`delete from public.org_memberships where organization_id in ('${orgA}','${orgB}'); delete from public.organizations where id in ('${orgA}','${orgB}');
      delete from private.google_sessions where user_id in (${created.map((id) => `'${id}'`).join(",") || "'00000000-0000-0000-0000-000000000000'"}) or google_sub='live-test'`);
    for (const id of created) await admin.auth.admin.deleteUser(id);
    console.log("(datos de prueba retirados)");
  } catch (e) {
    console.error("limpieza incompleta:", e.message);
  }
}
console.log(failed ? `\n${failed} verificación(es) fallaron` : "\nPuertas de Google verificadas contra Supabase real");
process.exit(failed ? 1 : 0);
