import "server-only";
import { serverDb } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.generated";
import { commandSchema, type Command } from "./command-schema";
import {
  createPickupToken,
  tokenHash,
  decryptPickupToken,
  pickupCode,
} from "@/features/pickup/server/tokens";
import { checkoutOpen } from "@/lib/launch-profile";
import { assertMockPayments } from "@/features/payments/server/provider";
import { orderSchema } from "../schemas";
import QRCode from "qrcode";
import { accountsRequired, guestOrdersAllowed } from "@/lib/access-policy";
import { passwordChangePending } from "@/lib/supabase/guards";
import { scenariosEnabled } from "@/features/payments/server/provider";
import { CommandFailure, errorCode, failureDetail } from "@/lib/errors";
import { isOwnStorageUrl } from "@/lib/storage-url";
/** Administración de la entrega en el lugar: cada acción es una función de la base que comprueba el permiso del local. */
const deliveryRpc = {
  venue_delivery: "venue_delivery_config",
  spot_save: "venue_spot_save",
  spot_bulk: "venue_spot_bulk",
  spot_delete: "venue_spot_delete",
  map_save: "venue_map_save",
  map_area: "venue_map_area",
  map_remove: "venue_map_remove",
} as const;
export async function executeCommand(raw: unknown) {
  // Checkout cerrado fuera de la demo mientras no exista el proveedor real (src/lib/launch-profile.ts): ningún pedido nuevo.
  if ((raw as { action?: unknown } | null)?.action === "create" && !checkoutOpen())
    throw new Error("CHECKOUT_CLOSED");
  assertMockPayments();
  const command = commandSchema.parse(raw);
  const db = await serverDb();
  const {
    data: { user },
    error: authError,
  } = await db.auth.getUser();
  if (
    authError &&
    ((authError.status && authError.status >= 500) ||
      authError.name === "AuthRetryableFetchError")
  )
    throw new Error("CONNECTION_ERROR");
  if (authError || !user) throw new Error("SESSION_REQUIRED");
  if (command.action === "create") await assertCanOrder(db, user.is_anonymous);
  let input: Json = command;
  // Simulated outcomes are for tests only: never selectable from the customer or bar UI.
  if (!scenariosEnabled() && "scenario" in command)
    input = { ...command, scenario: "approved" };
  if (command.action === "create")
    input = { ...(input as object), ...createPickupToken() };
  if (command.action === "resolve" && command.token) {
    const { token, ...rest } = command;
    input = { ...rest, tokenHash: tokenHash(token) };
  }
  if (command.action === "venue_branding") {
    if (!isOwnStorageUrl(command.coverUrl) || !isOwnStorageUrl(command.logoUrl))
      throw new Error("INVALID_BRANDING");
    const { data, error } = await db.rpc("update_venue_branding", { input });
    if (error) throw new Error(error.message);
    return data;
  }
  if (command.action === "bar_availability") {
    const { data, error } = await db.rpc("bar_availability", { input });
    if (error) throw new Error(await explainDenied(db, error.message));
    return data;
  }
  if (command.action === "venue_auto_accept") {
    const { data, error } = await db.rpc("venue_auto_accept", { input });
    if (error) throw new Error(await explainDenied(db, error.message));
    return data;
  }
  if (command.action in deliveryRpc) {
    const name = deliveryRpc[command.action as keyof typeof deliveryRpc];
    const { data, error } = await db.rpc(name, { input });
    if (error) throw new Error(await explainDenied(db, error.message));
    return data;
  }
  if (command.action === "order_change_spot") {
    const { data, error } = await db.rpc("order_change_spot", { input });
    if (error) throw new Error(await explainDenied(db, error.message));
    if (data && typeof data === "object" && !Array.isArray(data) && "error" in data)
      throw new CommandFailure(String(data.error), failureDetail(data));
    return enrichOrder(data);
  }
  if (command.action === "product_image") {
    if (!isOwnStorageUrl(command.imageUrl))
      throw new Error("INVALID_PRODUCT_IMAGE");
    const { data, error } = await db.rpc("update_product_image", { input });
    if (error) throw new Error(error.message);
    return data;
  }
  const { error: sweepError } = await db.rpc("sweep_orders");
  if (sweepError) throw new Error(sweepError.message);
  const { data, error } = await db.rpc("onza_command", { input });
  if (error) throw new Error(await explainDenied(db, error.message));
  if (
    data &&
    typeof data === "object" &&
    !Array.isArray(data) &&
    "error" in data
  )
    throw new CommandFailure(
      await explainDenied(db, String(data.error)),
      failureDetail(data),
    );
  if (
    command.action === "venue_update" ||
    command.action === "product_save" ||
    command.action === "product_availability" ||
    command.action === "product_archive"
  )
    return data;
  if (command.action === "attempt_status") return attemptStatus(data);
  // Canjear puntos es solo de cuentas registradas: la sesión invitada compra sin canje (la base también lo rechaza).
  if (command.action === "create" && command.redeemPoints && !user.is_anonymous)
    return applyPoints(db, data, command.redeemPoints);
  return enrichOrder(data);
}
/**
 * Canje de puntos justo después de crear el pedido (la base valida saldo, tope del local y que el cobro siga autorizado).
 * Si el canje no se puede aplicar el pedido sigue igual, a precio completo, y se avisa el motivo; un reintento con la misma clave
 * que ya canjeó no es un error.
 */
async function applyPoints(db: Awaited<ReturnType<typeof serverDb>>, created: unknown, points: number) {
  const id = created && typeof created === "object" && "id" in created ? String((created as { id: unknown }).id) : null;
  if (!id) return enrichOrder(created);
  const { error } = await db.rpc("loyalty_redeem_order", { p_order: id, p_points: points });
  let redeemError: string | undefined;
  if (error && !error.message.includes("ALREADY_REDEEMED")) redeemError = errorCode(new Error(error.message));
  // Se vuelve a leer el pedido para que traiga el canje y el cobro ya ajustados.
  const { data: fresh } = await db.rpc("onza_command", { input: { action: "get", orderId: id } });
  const order = await enrichOrder(fresh ?? created);
  return redeemError ? { ...order, redeem_error: redeemError } : order;
}
/**
 * Un "no autorizado" de una cuenta del equipo con contraseña temporal pendiente se informa como tal, para que la pantalla
 * lleve a cambiarla en lugar de mostrar un permiso perdido. Se consulta solo en el camino de fallo.
 */
async function explainDenied(
  db: Awaited<ReturnType<typeof serverDb>>,
  message: string,
) {
  if (message.includes("NOT_AUTHORIZED") && (await passwordChangePending(db)))
    return "PASSWORD_CHANGE_REQUIRED";
  return message;
}
/** Work accounts never buy; with accounts required a customer needs a session and a completed profile. */
async function assertCanOrder(
  db: Awaited<ReturnType<typeof serverDb>>,
  anonymous: boolean | undefined,
) {
  const { data: membership } = await db
    .from("memberships")
    .select("venue_id")
    .limit(1);
  if (membership?.length) throw new Error("STAFF_CANNOT_ORDER");
  // Con invitados (GUEST_ORDERS) comprar no exige cuenta ni perfil: la base lo refleja con accounts_required=false.
  if (!accountsRequired() || guestOrdersAllowed()) return;
  if (anonymous) throw new Error("ACCOUNT_REQUIRED");
  const { data: profile } = await db
    .from("profiles")
    .select("user_id")
    .maybeSingle();
  if (!profile) throw new Error("ONBOARDING_REQUIRED");
}
/** Resultado de un intento previo de checkout: sin pedido, o el pedido que creó (con su ticket si corresponde). */
async function attemptStatus(data: unknown) {
  if (
    data &&
    typeof data === "object" &&
    !Array.isArray(data) &&
    "attempt" in data &&
    data.attempt === "found" &&
    "order" in data
  )
    return { attempt: "found", order: await enrichOrder(data.order) };
  return { attempt: "none" };
}
export async function enrichOrder(data: unknown) {
  const order = orderSchema.parse(data);
  const { encrypted_token, ...safe } = order;
  if (encrypted_token) {
    let token: string;
    try {
      token = decryptPickupToken(encrypted_token);
    } catch {
      // One unreadable old ticket must not hide the order, its state or other orders.
      // Do not log the credential, change keys or silently issue another token.
      return { ...safe, ticket_error: "unavailable" };
    }
    const ticket = { ...safe, pickup_code: pickupCode(token) };
    try {
      return {
        ...ticket,
        qr_data_url: await QRCode.toDataURL(`onza:${token}`, {
          width: 256,
          margin: 3,
          errorCorrectionLevel: "M",
        }),
      };
    } catch {
      return { ...ticket, ticket_error: "qr_unavailable" };
    }
  }
  return safe;
}
export async function createOrder(
  input: Extract<Command, { action: "create" }>,
) {
  return executeCommand(input);
}
export async function acceptOrder(input: Command) {
  return executeCommand(input);
}
export async function readyOrder(input: Command) {
  return executeCommand(input);
}
export async function cancelOrder(input: Command) {
  return executeCommand(input);
}
export async function listOrders(
  venueId?: string,
  orderId?: string,
  before?: string,
) {
  const db = await serverDb();
  const {
    data: { user },
    error: authError,
  } = await db.auth.getUser();
  if (
    authError &&
    ((authError.status && authError.status >= 500) ||
      authError.name === "AuthRetryableFetchError")
  )
    throw new Error("CONNECTION_ERROR");
  if (!user) throw new Error("SESSION_REQUIRED");
  assertMockPayments();
  const { error: sweepError } = await db.rpc("sweep_orders");
  if (sweepError) throw new Error(sweepError.message);
  const { data, error } = await db.rpc("order_list", {
    venue_filter: venueId,
    order_filter: orderId,
    before_time: before,
  });
  if (error) throw new Error(await explainDenied(db, error.message));
  if (!Array.isArray(data)) throw new Error("INVALID_RESPONSE");
  const orders = await Promise.all(data.map(enrichOrder));
  return orderId ? Promise.all(orders.map((order) => withCancelReason(db, order))) : orders;
}
/** Motivo del local en un pedido cancelado. Sin la migración 059 (o si falla) el pedido se muestra igual, sin motivo. */
async function withCancelReason(db: Awaited<ReturnType<typeof serverDb>>, order: Awaited<ReturnType<typeof enrichOrder>>) {
  if (order.status !== "canceled") return order;
  const { data } = await db.rpc("order_cancel_note", { target: order.id });
  return typeof data === "string" && data ? { ...order, cancel_reason: data } : order;
}
