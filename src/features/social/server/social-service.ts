import "server-only";
import { requestUser } from "@/lib/supabase/request-user";
import {
  activitySchema,
  socialActionSchema,
  socialOverviewSchema,
  type DrinksOverview,
  type GiftOverview,
  type Outing,
  type SocialAction,
} from "../types";

/** Todo lo social pasa por funciones de la base que validan cuenta, alcance y vencimiento (202611270027). */
async function db() {
  const { db: client, user, error } = await requestUser();
  if (error && ((error.status ?? 0) >= 500 || error.name === "AuthRetryableFetchError"))
    throw new Error("CONNECTION_ERROR");
  if (error || !user) throw new Error("SESSION_REQUIRED");
  return client;
}

export async function getSocialOverview() {
  const { data, error } = await (await db()).rpc("social_overview");
  if (error) throw new Error(error.message);
  return socialOverviewSchema.parse(data);
}

export async function getVenueActivity() {
  const { data, error } = await (await db()).rpc("venue_activity");
  if (error) throw new Error(error.message);
  return activitySchema.parse(data);
}

export async function getGifts() {
  const { data, error } = await (await db()).rpc("gift_overview");
  if (error) throw new Error(error.message);
  return data as GiftOverview;
}

/**
 * Regalos. Proponer crea el regalo a nombre de quien envía (la base valida amistad, mayoría de edad, producto y que el local
 * acepte regalos) y queda en `awaiting_payment`: el cobro va integrado al pedido (202611270031), y esa integración no está
 * hecha. Este servicio NUNCA marca un regalo como pagado.
 */
async function runGift(command: Extract<ReturnType<typeof socialActionSchema.parse>, { action: `gift_${string}` }>) {
  const client = await db();
  if (command.action === "gift_propose") {
    const { data, error } = await client.rpc("gift_propose", {
      input: { recipientId: command.recipientId, venueId: command.venueId, productId: command.productId, message: command.message },
    });
    if (error) throw new Error(error.message);
    return data as { id: string; status: string };
  }
  if (command.action === "gift_respond") {
    const { data, error } = await client.rpc("gift_respond", { gift: command.giftId, accept: command.accept });
    if (error) throw new Error(error.message);
    return data as { id: string; status: string; delivery_code?: string };
  }
  const { data, error } = await client.rpc("gift_cancel", { gift: command.giftId });
  if (error) throw new Error(error.message);
  return data as { id: string; status: string };
}

export async function getDrinks() {
  const { data, error } = await (await db()).rpc("drinks_overview");
  if (error) throw new Error(error.message);
  return data as DrinksOverview;
}
export async function getDrinkFriends() {
  const { data, error } = await (await db()).rpc("drinks_friends");
  if (error) throw new Error(error.message);
  return data as { user_id: string; total: number }[];
}
export async function getOutings() {
  const { data, error } = await (await db()).rpc("outings_list");
  if (error) throw new Error(error.message);
  return data as Outing[];
}

/** Contador de drinks y salidas (202612020055): cada función de la base valida dueño, amistad y datos. */
async function runDrinksOrOuting(command: SocialAction) {
  const client = await db();
  const call = () => {
    switch (command.action) {
      case "drinks_add":
        return client.rpc("drinks_add", { input: command.input });
      case "drinks_edit":
        return client.rpc("drinks_edit", { log: command.logId, input: command.input });
      case "drinks_delete":
        return client.rpc("drinks_delete", { log: command.logId });
      case "drinks_exclude":
        return client.rpc("drinks_exclude", { item: command.itemId, excluded: command.excluded });
      case "drinks_share":
        return client.rpc("drinks_share", { share: command.share });
      case "outing_create":
        return client.rpc("outing_create", {
          input: { title: command.title, startsAt: command.startsAt, note: command.note, venueIds: command.venueIds, invitees: command.invitees },
        });
      case "outing_rsvp":
        return client.rpc("outing_rsvp", { outing: command.outingId, status: command.status });
      case "outing_vote":
        return client.rpc("outing_vote", { outing: command.outingId, venue: command.venueId });
      default:
        throw new Error("INVALID_INPUT");
    }
  };
  const { data, error } = await call();
  if (error) throw new Error(error.message);
  return data;
}

export async function runSocialAction(raw: unknown) {
  const command = socialActionSchema.parse(raw);
  if (command.action.startsWith("gift_")) return { gift: await runGift(command as Parameters<typeof runGift>[0]) };
  if (command.action.startsWith("drinks_") || command.action.startsWith("outing_")) return { result: await runDrinksOrOuting(command) };
  const client = await db();
  const call = () => {
    switch (command.action) {
      case "checkin":
        return client.rpc("social_checkin", {
          input: { venueId: command.venueId, minutes: command.minutes, share: command.share },
        });
      case "checkout":
        return client.rpc("social_checkout");
      case "share":
        return client.rpc("social_share", { share: command.share });
      case "friend_request":
        return client.rpc("social_friend_request", { handle: command.username });
      case "friend_respond":
        return client.rpc("social_friend_respond", {
          request: command.requestId,
          accept: command.accept,
        });
      case "friend_remove":
        return client.rpc("social_friend_remove", { friend: command.friendId });
      default:
        throw new Error("INVALID_INPUT");
    }
  };
  const { error } = await call();
  if (error) throw new Error(error.message);
  return getSocialOverview();
}
