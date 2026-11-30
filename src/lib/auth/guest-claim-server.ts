import "server-only";
import { cookies } from "next/headers";
import { adminDb } from "@/lib/supabase/admin";
import { claimGuestOrders } from "./guest-claim";
import { GUEST_TICKET_COOKIE, guestTicketSecret, readGuestTicket } from "./guest-ticket";

/**
 * Traslada los pedidos del invitado del comprobante a la cuenta identificada `userId` y borra el comprobante. No falla nunca:
 * sin comprobante, con uno vencido o si la base se niega, simplemente no mueve nada.
 */
export async function claimWithGuestTicket(userId: string) {
  const store = await cookies();
  const guestId = await readGuestTicket(store.get(GUEST_TICKET_COOKIE)?.value, guestTicketSecret());
  try {
    store.delete({ name: GUEST_TICKET_COOKIE, path: "/" });
  } catch {
    /* Desde un componente de servidor no se pueden borrar cookies; el comprobante caduca solo. */
  }
  if (!guestId) return 0;
  return claimGuestOrders((name, args) => adminDb().rpc(name, args), guestId, { userId, scope: "customer" });
}
