import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { rewardsPilotEnabled } from "@/features/rewards-pilot/flag";
import { OwnerPilot } from "@/features/rewards-pilot/components/owner-pilot";
import { buildOwnerData } from "@/features/rewards-pilot/owner-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Recompensas del dueño (piloto) · Onza", robots: { index: false, follow: false } };

/** Tablero del dueño del piloto: prototipo con datos ficticios. Con el contrato real irá bajo /panel, con la membresía del local. */
export default async function Page() {
  if (!rewardsPilotEnabled()) notFound();
  const data = await buildOwnerData();
  return (
    <div className="page sx rp-wide">
      <div className="page-head"><h1>Recompensas: retorno del piloto</h1></div>
      <OwnerPilot data={data} />
    </div>
  );
}
