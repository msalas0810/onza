import { z } from "zod";

/** Duraciones permitidas de un check-in (la base solo acepta estas: 202611270027). */
export const checkinMinutes = [60, 120, 180] as const;

const venueRef = z.object({
  name: z.string(),
  slug: z.string(),
  expiresAt: z.string(),
});
export const socialOverviewSchema = z.object({
  me: z.object({ username: z.string(), name: z.string() }).nullable(),
  checkin: z
    .object({
      venueId: z.string(),
      venueName: z.string(),
      venueSlug: z.string(),
      expiresAt: z.string(),
      share: z.boolean(),
    })
    .nullable(),
  friends: z.array(
    z.object({
      id: z.string(),
      username: z.string(),
      name: z.string(),
      venue: venueRef.nullable(),
    }),
  ),
  incoming: z.array(z.object({ id: z.string(), username: z.string(), name: z.string() })),
  outgoing: z.array(z.object({ id: z.string(), username: z.string() })),
});
export type SocialOverview = z.infer<typeof socialOverviewSchema>;

export const activitySchema = z.array(
  z.object({
    venueId: z.string(),
    name: z.string(),
    slug: z.string(),
    zone: z.string().nullable(),
    latitude: z.number(),
    longitude: z.number(),
    level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  }),
);

/** El nivel nunca es un número de personas: es un rango (5–9, 10–24, 25 o más). */
export const activityLevelLabel: Record<1 | 2 | 3, string> = {
  1: "Algo de movimiento",
  2: "Movido",
  3: "Lleno",
};

/** Registro de un drink (202612020055). La base vuelve a validar todo. */
export const DRINK_KINDS = ["beer", "wine", "cocktail", "shot", "spirit", "zero", "other"] as const;
export const DRINK_KIND_LABELS: Record<(typeof DRINK_KINDS)[number], string> = {
  beer: "Cerveza", wine: "Vino", cocktail: "Cóctel", shot: "Shot", spirit: "Licor", zero: "Bebida sin alcohol", other: "Otra bebida",
};
const drinkInput = z.object({
  kind: z.enum(DRINK_KINDS),
  qty: z.number().int().min(1).max(9999),
  name: z.string().trim().max(40).default(""),
  note: z.string().trim().max(80).default(""),
  venueId: z.string().uuid().nullish(),
  outingId: z.string().uuid().nullish(),
  loggedAt: z.string().datetime({ offset: true }).optional(),
});

export const socialActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("checkin"),
    venueId: z.string().uuid(),
    minutes: z.union([z.literal(60), z.literal(120), z.literal(180)]),
    share: z.boolean().default(false),
  }),
  z.object({ action: z.literal("checkout") }),
  z.object({ action: z.literal("share"), share: z.boolean() }),
  z.object({
    action: z.literal("friend_request"),
    username: z.string().trim().min(1).max(40),
  }),
  z.object({
    action: z.literal("friend_respond"),
    requestId: z.string().uuid(),
    accept: z.boolean(),
  }),
  z.object({ action: z.literal("friend_remove"), friendId: z.string().uuid() }),
  z.object({
    action: z.literal("gift_propose"),
    recipientId: z.string().uuid(),
    venueId: z.string().uuid(),
    productId: z.string().uuid(),
    message: z.string().trim().max(140).default(""),
  }),
  z.object({ action: z.literal("gift_respond"), giftId: z.string().uuid(), accept: z.boolean() }),
  z.object({ action: z.literal("gift_cancel"), giftId: z.string().uuid() }),
  z.object({ action: z.literal("drinks_add"), input: drinkInput }),
  z.object({ action: z.literal("drinks_edit"), logId: z.string().uuid(), input: drinkInput }),
  z.object({ action: z.literal("drinks_delete"), logId: z.string().uuid() }),
  z.object({ action: z.literal("drinks_exclude"), itemId: z.string().uuid(), excluded: z.boolean() }),
  z.object({ action: z.literal("drinks_share"), share: z.boolean() }),
  z.object({
    action: z.literal("outing_create"),
    title: z.string().trim().min(1).max(50),
    startsAt: z.string().datetime({ offset: true }),
    note: z.string().trim().max(120).default(""),
    venueIds: z.array(z.string().uuid()).min(1).max(4),
    invitees: z.array(z.string().uuid()).min(1).max(20),
  }),
  z.object({ action: z.literal("outing_rsvp"), outingId: z.string().uuid(), status: z.enum(["going", "maybe", "declined"]) }),
  z.object({ action: z.literal("outing_vote"), outingId: z.string().uuid(), venueId: z.string().uuid() }),
]);
export type SocialAction = z.infer<typeof socialActionSchema>;

/** Regalos de tragos (202611270031). El código de entrega solo llega una vez, al aceptar. */
export type GiftPerson = import("@/features/game/types").AvatarCard;
export type Gift = { id: string; status: "awaiting_payment" | "pending" | "accepted" | "declined" | "canceled" | "expired" | "delivered"; message: string; venue_id: string; product_id: string; expires_at: string; created_at: string; from?: GiftPerson; to?: GiftPerson };
export type GiftOverview = { available: boolean; received: Gift[]; sent: Gift[] };

export type DrinkKind = (typeof DRINK_KINDS)[number];
export type DrinkTotals = { total: number; order: number; manual: number; alcohol: number; zero: number; other: number; venues: string[] };
export type DrinkLog = { id: string; source: "order" | "manual"; kind: DrinkKind; name: string; qty: number; venue_id: string | null; venue_name: string | null; outing_id: string | null; note: string; logged_at: string; day: string; order_id: string | null; excluded: boolean };
export type DrinksOverview = { day: string; share: boolean; today: DrinkTotals; logs: DrinkLog[] };
export type Outing = {
  id: string; title: string; starts_at: string; note: string; mine: boolean; host: GiftPerson; my_status: "invited" | "going" | "maybe" | "declined"; my_vote: string | null;
  venues: { id: string; name: string; votes: number }[];
  members: { user: GiftPerson; status: "invited" | "going" | "maybe" | "declined"; drinks: number | null }[];
};
