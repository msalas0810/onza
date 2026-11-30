import "server-only";
import { cache } from "react";
import { serverDb } from "./server";

/**
 * Usuario de la petición actual, consultado UNA vez. `auth.getUser()` es una ida y vuelta al servidor de Auth (valida el token,
 * no solo lo lee); el layout, la página y sus servicios lo pedían cada uno por separado. `cache` de React lo comparte dentro del
 * mismo render del servidor (nunca entre peticiones ni entre personas). Los permisos los sigue decidiendo la base.
 */
export const requestUser = cache(async () => {
  const db = await serverDb();
  const { data, error } = await db.auth.getUser();
  return { db, user: data.user, error };
});
