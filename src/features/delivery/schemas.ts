import { z } from "zod";

// Esquemas de validación de entrega. Viven aparte de `types.ts` para que las etiquetas y ayudantes puros
// (spotText, groupSpots…) no arrastren zod al JavaScript de pantallas que solo los muestran.
const pointTuple = z.tuple([z.number(), z.number()]);
export const shapeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("circle"), x: z.number(), y: z.number(), r: z.number() }),
  z.object({ kind: z.literal("polygon"), points: z.array(pointTuple) }),
]);
export const spotSchema = z.object({
  id: z.string(),
  venue_id: z.string(),
  label: z.string(),
  area: z.string(),
  position: z.number(),
  enabled: z.boolean(),
  /** Dónde está el lugar sobre el mapa; nulo si solo existe en la lista. */
  shape: shapeSchema.nullable().optional(),
});
/** El mapa vigente de un local: imagen, medidas y área de servicio (polígonos 0..1; vacía = toda la imagen). */
export const mapSchema = z.object({
  id: z.string(),
  imageUrl: z.string(),
  width: z.number(),
  height: z.number(),
  serviceArea: z.array(z.object({ points: z.array(pointTuple) })),
});
export const deliveryOptionsSchema = z.object({
  mode: z.enum(["bar", "both", "location"]),
  noun: z.string(),
  pickupLabel: z.string(),
  spots: z.array(spotSchema),
  /** Mapa vigente del local, o null si el cliente elige de la lista. */
  map: mapSchema.nullable().optional(),
});
