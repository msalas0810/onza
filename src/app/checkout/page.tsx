import { Checkout } from "@/features/orders/components/checkout";
import { accountsRequired, guestOrdersAllowed } from "@/lib/access-policy";
import Link from "next/link";
import { checkoutOpen } from "@/lib/launch-profile";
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
  // Perfil comercial: checkout cerrado hasta que el proveedor de pagos real esté habilitado (nunca hay un cobro simulado en producción).
  if (!checkoutOpen())
    return (
      <div className="page">
        <h1>Pedidos próximamente</h1>
        <p className="muted">
          Todavía no se pueden hacer pedidos en línea. Podés mirar los locales y sus cartas.
        </p>
        <p>
          <Link href="/">Volver a Explorar</Link>
        </p>
      </div>
    );
  const accounts = accountsRequired() || guestOrdersAllowed();
  const { member, profiled } = accounts ? await customer() : { member: false, profiled: false };
  return (
    <div className="page">
      <Checkout accounts={accounts} member={member} profiled={profiled} demo={demoPayments()} notice={paymentNotice()} />
    </div>
  );
}
