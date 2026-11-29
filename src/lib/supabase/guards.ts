import "server-only";
import { serverDb } from "./server";

/**
 * Autoriza una pantalla o ruta del equipo. Distingue tres fallos para que la interfaz pueda actuar:
 * SESSION_REQUIRED (sin sesión del equipo → volver a entrar), PASSWORD_CHANGE_REQUIRED (clave temporal pendiente) y
 * NOT_AUTHORIZED (la cuenta no tiene acceso a este local, o se lo quitaron).
 */
export async function requireVenue(venueId: string, adminOnly = false) {
  const db = await serverDb();
  const {
    data: { user },
    error,
  } = await db.auth.getUser();
  if (error || !user || user.is_anonymous) throw new Error("SESSION_REQUIRED");
  const { data, error: permissionError } = await db.rpc("has_venue_access", {
    venue: venueId,
    admin_only: adminOnly,
  });
  if (permissionError) throw new Error("CONNECTION_ERROR");
  if (!data) throw new Error("NOT_AUTHORIZED");
  return { db, user };
}

