import "server-only";
import { z } from "zod";
import { requireVenue } from "@/lib/supabase/guards";

export const teamMemberSchema = z.object({
  userId: z.string(),
  email: z.string().nullable(),
  name: z.string(),
  role: z.enum(["bartender", "admin", "onza"]),
  mustChangePassword: z.boolean(),
  self: z.boolean(),
});
export type TeamMember = z.infer<typeof teamMemberSchema>;

export const teamCommandSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("role"),
    venueId: z.string().uuid(),
    userId: z.string().uuid(),
    role: z.enum(["bartender", "admin"]),
  }),
  z.object({
    action: z.literal("revoke"),
    venueId: z.string().uuid(),
    userId: z.string().uuid(),
  }),
]);
export type TeamCommand = z.infer<typeof teamCommandSchema>;

export async function listTeam(venueId: string) {
  const { db } = await requireVenue(venueId, true);
  const { data, error } = await db.rpc("list_venue_team", { venue: venueId });
  if (error) throw new Error(error.message);
  return z.array(teamMemberSchema).parse(data);
}

/**
 * Los permisos se comprueban dos veces: aquí con la sesión de quien llama (administrador de ese local) y otra vez dentro de
 * la base. Cambiar permiso y quitar acceso corren como la propia persona administradora.
 */
export async function executeTeamCommand(raw: unknown) {
  const command = teamCommandSchema.parse(raw);
  const { db } = await requireVenue(command.venueId, true);
  if (command.action === "role") {
    const { error } = await db.rpc("team_set_role", {
      venue: command.venueId,
      member: command.userId,
      new_role: command.role,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  }
  if (command.action === "revoke") {
    const { data, error } = await db.rpc("team_revoke", {
      venue: command.venueId,
      member: command.userId,
    });
    if (error) throw new Error(error.message);
    return data;
  }
  // Ya no hay alta con contraseña temporal: el personal entra con Google y lo autoriza una invitación (/panel/personal).
  throw new Error("INVALID_INPUT");
}
