import { ButtonLink } from "@/components/ui/primitives";
import { getVenues } from "@/features/catalog/server/queries";
import { VenueList } from "@/features/catalog/components/venue-list";
import { Activity } from "lucide-react";
import { ConfigurationState } from "@/components/ui/configuration-state";
import { socialEnabled } from "@/lib/social-flag";
import { ActiveOrderStrip } from "@/features/orders/components/active-order-strip";

export const dynamic = "force-dynamic";
export default async function Home() {
  let venues;
  try {
    venues = await getVenues();
  } catch (error) {
    return (
      <div className="page wide">
        <div className="page-head">
          <h1>Explorar</h1>
        </div>
        <ConfigurationState error={error} />
      </div>
    );
  }
  return (
    <div className="page wide">
      <div className="page-head row between wrap">
        <h1>Explorar</h1>
        {socialEnabled() && (
          <ButtonLink variant="secondary" size="sm" href="/actividad">
            <Activity size={16} aria-hidden="true" /> Actividad
          </ButtonLink>
        )}
      </div>
      <ActiveOrderStrip />
      <VenueList venues={venues} />
    </div>
  );
}
