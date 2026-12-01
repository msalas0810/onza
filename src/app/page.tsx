import { getVenues } from "@/features/catalog/server/queries";
import { VenueList } from "@/features/catalog/components/venue-list";
import Link from "next/link";
import { Activity, Users } from "lucide-react";
import { ConfigurationState } from "@/components/ui/configuration-state";

/** ONZA Social es un extra: se abre aparte y vuelve a los pedidos con un solo toque. */
function SocialLink() {
  return (
    <Link className="btn secondary sm" href="/preview/social">
      <Users size={16} aria-hidden="true" /> Social
    </Link>
  );
}

export const dynamic = "force-dynamic";
export default async function Home() {
  let venues;
  try {
    venues = await getVenues();
  } catch (error) {
    return (
      <div className="page wide">
        <div className="page-head row between wrap">
          <h1>Explorar</h1>
          <SocialLink />
        </div>
        <ConfigurationState error={error} />
      </div>
    );
  }
  return (
    <div className="page wide">
      <div className="page-head row between wrap">
        <h1>Explorar</h1>
        <div className="row wrap">
          <SocialLink />
          <Link className="btn secondary sm" href="/actividad">
            <Activity size={16} aria-hidden="true" /> Actividad
          </Link>
        </div>
      </div>
      <VenueList venues={venues} />
    </div>
  );
}
