import { Checkout } from "@/features/orders/components/checkout";
import { accountsRequired, guestOrdersAllowed } from "@/lib/access-policy";
import { serverDb } from "@/lib/supabase/server";
export const dynamic = "force-dynamic";

/**
 * Con cuentas obligatorias todos son clientes identificados. Con invitados, solo lo es quien ya tiene perfil: el resto (invitados y
 * cuentas sin perfil) confirma mayoría de edad y condiciones en la compra, que es lo único que se les pide.
 */
async function identifiedCustomer() {
  if (!guestOrdersAllowed()) return accountsRequired();
  try {
    const { data } = await (await serverDb()).rpc("current_account");
    const account = data as { kind?: string; onboarded?: boolean } | null;
    return account?.kind === "customer" && account.onboarded === true;
  } catch {
    return false;
  }
}

export default async function Page() {
  return (
    <div className="page">
      <Checkout accounts={await identifiedCustomer()} />
    </div>
  );
}
