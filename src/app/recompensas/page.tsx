import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { rewardsPilotEnabled } from "@/features/rewards-pilot/flag";
import { CustomerPilot } from "@/features/rewards-pilot/components/customer-pilot";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Recompensas (piloto) · Onza", robots: { index: false, follow: false } };

/** Prototipo del cliente. El proxy ya responde 404 con el piloto apagado; esta comprobación es la segunda llave. */
export default function Page() {
  if (!rewardsPilotEnabled()) notFound();
  return (
    <div className="page sx">
      <div className="page-head"><h1>Recompensas</h1></div>
      <CustomerPilot />
    </div>
  );
}
