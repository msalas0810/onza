import { z } from "zod";
import type { Json } from "@/lib/supabase/database.generated";
import { SLOTS } from "./types";

// Esquemas del juego. Aparte de `types.ts` para que etiquetas y constantes no arrastren zod al cliente.
const uuid = z.string().uuid();
const slug = /^[a-z0-9-]{1,20}$/;
/** Acciones del jugador. Todo se vuelve a validar en la base; esto solo acota lo que llega al servidor. */
export const gameActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("buy"), itemId: uuid }),
  z.object({ action: z.literal("equip"), slot: z.enum(SLOTS), itemId: uuid.nullable() }),
  z.object({ action: z.literal("base"), skin: z.string().regex(slug), body: z.string().regex(slug) }),
  z.object({
    action: z.literal("privacy"),
    presence: z.enum(["everyone", "friends", "nobody"]),
    showInRankings: z.boolean(),
  }),
  z.object({
    action: z.literal("story_create"),
    venueId: uuid,
    productId: uuid.nullish(),
    mediaPath: z.string().max(200),
    mediaType: z.enum(["image", "video"]),
    caption: z.string().max(200).default(""),
    visibility: z.enum(["friends", "public"]).default("friends"),
  }),
  z.object({ action: z.literal("story_delete"), storyId: uuid }),
  z.object({ action: z.literal("story_report"), storyId: uuid, reason: z.string().min(3).max(200) }),
]);

/** Valor JSON arbitrario (para campos que la base valida a su manera). */
export const jsonSchema: z.ZodType<Json> = z.lazy(() =>
  z.union([z.string(), z.number(), z.boolean(), z.null(), z.array(jsonSchema), z.record(z.string(), jsonSchema)]),
);
