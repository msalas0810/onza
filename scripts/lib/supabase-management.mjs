// Acceso de scripts a un proyecto Supabase alojado por la Management API (SQL como administrador y claves del proyecto).
// El token va en SUPABASE_ACCESS_TOKEN; en entornos con un proxy que inyecta la credencial puede omitirse.
// Nunca imprime claves ni las guarda en disco.

const API = "https://api.supabase.com/v1";

export const projectRefOf = (supabaseUrl) => {
  const host = new URL(supabaseUrl).hostname;
  const ref = host.split(".")[0];
  if (!/^[a-z0-9]{20}$/.test(ref)) throw new Error(`No reconozco el proyecto en ${host}`);
  return ref;
};

const headers = () => ({
  "Content-Type": "application/json",
  ...(process.env.SUPABASE_ACCESS_TOKEN ? { Authorization: `Bearer ${process.env.SUPABASE_ACCESS_TOKEN}` } : {}),
});

/** Ejecuta SQL como administrador del proyecto. Devuelve las filas (JSON). */
export async function managementSql(ref, query) {
  const response = await fetch(`${API}/projects/${ref}/database/query`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ query }),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`SQL falló (${response.status}): ${body?.message ?? "sin detalle"}`);
  return body;
}

/** Clave service_role del proyecto (solo en memoria). */
export async function serviceRoleKey(ref) {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) return process.env.SUPABASE_SERVICE_ROLE_KEY;
  const response = await fetch(`${API}/projects/${ref}/api-keys?reveal=true`, { headers: headers() });
  if (!response.ok) throw new Error(`No pude leer las claves del proyecto (${response.status})`);
  const keys = await response.json();
  const key = keys.find((k) => k.name === "service_role" || k.secret_jwt_template?.role === "service_role")?.api_key;
  if (!key) throw new Error("El proyecto no devolvió una clave service_role");
  return key;
}

export const sqlString = (value) => (value === null || value === undefined ? "null" : `'${String(value).replaceAll("'", "''")}'`);
