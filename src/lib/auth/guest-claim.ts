import type { LoginSuccess } from "./google-login";

type Rpc = (name: "claim_guest_orders", args: { p_guest: string; p_user: string }) => PromiseLike<{ data: unknown; error: unknown }>;

/**
 * Quien pidió como invitado y luego entra con Google (portal de clientes) conserva sus pedidos: se trasladan a su cuenta. El
 * identificador del invitado sale de la sesión anónima vigente del propio navegador (no de la petición) y la base verifica que el
 * origen sea anónimo y el destino una cuenta personal. Nunca rompe el inicio de sesión: si algo falla, el pedido sigue en su sesión.
 */
export async function claimGuestOrders(rpc: Rpc, guestId: string | null, login: Pick<LoginSuccess, "userId" | "scope">) {
  if (!guestId || login.scope !== "customer" || guestId === login.userId) return 0;
  try {
    const { data, error } = await rpc("claim_guest_orders", { p_guest: guestId, p_user: login.userId });
    return error || typeof data !== "number" ? 0 : data;
  } catch {
    return 0;
  }
}
