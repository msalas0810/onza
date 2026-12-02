import "server-only";
import { requestUser } from "@/lib/supabase/request-user";
import { adminDb } from "@/lib/supabase/admin";
import { assertMockPayments } from "@/features/payments/server/provider";
import {
  activitySchema,
  socialActionSchema,
  socialOverviewSchema,
  type GiftOverview,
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
 * acepte regalos); el pago es SIMULADO, igual que el resto de la app: `assertMockPayments` corta si hubiera pagos reales, y
 * solo el servidor, con la clave de servicio, lo marca como pagado. El navegador nunca marca un pago.
 */
async function runGift(command: Extract<ReturnType<typeof socialActionSchema.parse>, { action: `gift_${string}` }>) {
  const client = await db();
  if (command.action === "gift_propose") {
    assertMockPayments();
    const { data, error } = await client.rpc("gift_propose", {
      input: { recipientId: command.recipientId, venueId: command.venueId, productId: command.productId, message: command.message },
    });
    if (error) throw new Error(error.message);
    const gift = data as { id: string };
    const paid = await adminDb().rpc("gift_mark_paid", { gift: gift.id, order_id: null as unknown as string });
    if (paid.error) {
      await client.rpc("gift_cancel", { gift: gift.id });
      throw new Error(paid.error.message);
    }
    return { id: gift.id, status: "pending", simulated: true };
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

export async function runSocialAction(raw: unknown) {
  const command = socialActionSchema.parse(raw);
  if (command.action.startsWith("gift_")) return { gift: await runGift(command as Parameters<typeof runGift>[0]) };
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
