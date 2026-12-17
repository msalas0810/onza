import { Checkout } from "@/features/orders/components/checkout";
import { accountsRequired, guestOrdersAllowed } from "@/lib/access-policy";
import { serverDb } from "@/lib/supabase/server";
import { demoPayments, paymentNotice } from "@/lib/payment-mode";
export const dynamic = "force-dynamic";

/**
 * Cuenta registrada (puntos, lista de espera) y perfil (ya aceptó mayoría de edad y condiciones). El invitado y la cuenta sin
 * perfil confirman ambas cosas al pedir, que es lo único que se les pide. El tipo de cuenta lo decide la base.
 */
async function customer() {
  try {
    const { data } = await (await serverDb()).rpc("current_account");
    const account = data as { kind?: string; onboarded?: boolean } | null;
    const member = account?.kind === "customer";
    return { member, profiled: member && account?.onboarded === true };
  } catch {
    return { member: false, profiled: false };
  }
}

export default async function Page() {
  const accounts = accountsRequired() || guestOrdersAllowed();
  const { member, profiled } = accounts ? await customer() : { member: false, profiled: false };
  return (
    <div className="page">
      <Checkout accounts={accounts} member={member} profiled={profiled} demo={demoPayments()} notice={paymentNotice()} />
    </div>
  );
}
