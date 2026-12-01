// Reconoce valores de Supabase que NUNCA deben terminar en el JavaScript público ni en un log. Nunca imprime el valor.
// Causa real (D-2026-12-01-02): un token personal `sbp_…` quedó en la variable NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY de GitHub,
// se compiló dentro del bundle de la Preview y GitHub lo imprimió en un registro público.

const SECRET_PATTERNS = [
  [/^sbp_[0-9a-f]{40}$/i, "token personal de Supabase (sbp_…)"],
  [/^sb_secret_[A-Za-z0-9_-]{16,}$/, "clave secreta de Supabase (sb_secret_…)"],
];
// En un texto grande (bundle): los mismos patrones sin anclas, más un JWT con role=service_role.
const SECRET_IN_TEXT = [/sbp_[0-9a-f]{40}/, /sb_secret_[A-Za-z0-9_-]{16,}/];
const JWT = /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g;

function jwtRole(token) {
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return (
      JSON.parse(Buffer.from(payload, "base64").toString("utf8")).role ?? null
    );
  } catch {
    return null;
  }
}

/** Descripción del tipo de secreto si el valor lo parece; `null` si no. */
export function secretShapedSupabaseKey(value) {
  const key = (value ?? "").trim();
  for (const [pattern, label] of SECRET_PATTERNS)
    if (pattern.test(key)) return label;
  if (key.split(".").length === 3 && jwtRole(key) === "service_role")
    return "clave service_role de Supabase";
  return null;
}

/** ¿El texto (un archivo del bundle) contiene algún secreto de Supabase? Devuelve las etiquetas, sin valores. */
export function secretsInText(text) {
  const found = new Set();
  for (const pattern of SECRET_IN_TEXT)
    if (pattern.test(text))
      found.add(
        pattern.source.startsWith("sbp_")
          ? "token personal sbp_"
          : "clave sb_secret_",
      );
  for (const token of text.match(JWT) ?? [])
    if (jwtRole(token) === "service_role") found.add("JWT service_role");
  return [...found];
}

/** Problemas de una clave publicable de Supabase (nueva `sb_publishable_…` o JWT anon heredado). Los mensajes no incluyen el valor. */
export function publishableKeyProblems(value) {
  const key = (value ?? "").trim();
  if (!key) return ["Falta NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY."];
  const secret = secretShapedSupabaseKey(key);
  if (secret)
    return [
      `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY contiene un ${secret}, no una clave publicable. Se corta antes de compilar para que no llegue al JavaScript público. Revocalo y cargá la clave publicable (sb_publishable_…).`,
    ];
  const modern = /^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(key);
  const legacy = key.split(".").length === 3 && jwtRole(key) === "anon";
  if (!modern && !legacy)
    return [
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY no tiene la forma de una clave publicable de Supabase (sb_publishable_… o JWT anon).",
    ];
  return [];
}
