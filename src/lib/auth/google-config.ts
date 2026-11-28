/**
 * Client ID de Google (OAuth «Aplicación web»). Es PÚBLICO (viaja al navegador), pero se lee del entorno del servidor en cada
 * petición para poder cambiarlo con una variable del Worker sin recompilar. Sin él, el botón no se muestra y la ruta responde 503.
 */
const CLIENT_ID = /^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/;
export function googleClientId(env: Record<string, string | undefined> = process.env): string | null {
  const value = (env.GOOGLE_CLIENT_ID ?? "").trim();
  return CLIENT_ID.test(value) ? value : null;
}
export const GOOGLE_NONCE_COOKIE = "onza_g_nonce";
