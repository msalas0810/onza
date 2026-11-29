import "server-only";

/**
 * ¿Muestra la app el formulario de contraseña del equipo, empresas y operador?
 * Refleja el flag `private.configuration.staff_password_login` (migración 045), que solo puede encenderse con la demo activa.
 * Esta variable decide la interfaz; la autorización real la sigue decidiendo la base.
 */
export const staffPasswordLogin = (env: Record<string, string | undefined> = process.env) =>
  env.STAFF_PASSWORD_LOGIN === "true";
