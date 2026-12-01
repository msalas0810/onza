import "server-only";
/**
 * «Continuar con Apple» se muestra solo cuando el proveedor Apple está configurado en Supabase Auth (Services ID, clave y
 * redirección). Mientras no lo esté, el botón no se dibuja: nunca una opción que falla.
 */
export const appleLoginEnabled = (env: Record<string, string | undefined> = process.env) => env.APPLE_LOGIN === "true";
