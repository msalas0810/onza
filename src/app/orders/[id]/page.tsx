import { OrderDetail } from "@/features/orders/components/order-detail";
import { JoinRewards } from "@/features/account/components/join-rewards";
import { accountsRequired, guestOrdersAllowed } from "@/lib/access-policy";
import { currentAccount } from "@/lib/account";
import { demoPayments, paymentNoticeShort } from "@/lib/payment-mode";
export const dynamic = "force-dynamic";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  // Después de comprar, el invitado ve una invitación discreta a registrarse; nunca bloquea el seguimiento del pedido.
  const guest =
    (accountsRequired() || guestOrdersAllowed()) && (await currentAccount()).account.kind === "guest";
  return (
    <div className="page">
      <OrderDetail id={id} demo={demoPayments()} paymentLabel={paymentNoticeShort()} />
      {guest && (
        <div style={{ marginTop: 24 }}>
          <JoinRewards next={`/orders/${id}`} />
        </div>
      )}
    </div>
  );
}
