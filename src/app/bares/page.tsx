import { ErrorState } from "@/components/ui/primitives";
import { errorMessage } from "@/lib/errors";
import { getBarMap, getPresence } from "@/features/game/server/game-service";
import { getGifts, getSocialOverview } from "@/features/social/server/social-service";
import { BarMapView } from "@/features/social-ui/bar-map";
import { SocialNav } from "@/features/social-ui/nav";
import { productsByVenue } from "@/features/social-ui/server/data";
import type { Presence } from "@/features/game/types";
import "@/features/social-ui/social-ui.css";

export const dynamic = "force-dynamic";

export default async function Page() {
  let data;
  try {
    const [map, overview, products, gifts] = await Promise.all([getBarMap(), getSocialOverview(), productsByVenue().catch(() => ({})), getGifts().catch(() => ({ available: false }))]);
    const presence: Record<string, Presence> = {};
    await Promise.all(map.venues.map(async (v) => { try { presence[v.venueId] = await getPresence(v.venueId); } catch { /* sin presencia visible */ } }));
    data = { map, presence, products, checkedIn: overview.checkin?.venueId ?? null, giftsAvailable: gifts.available };
  } catch (error) {
    return (
      <div className="page sx">
        <div className="page-head"><h1>Mapa de bares</h1></div>
        <ErrorState message={errorMessage(error)} />
      </div>
    );
  }
  return (
    <div className="page sx">
      <div className="sx-stack">
        <SocialNav current="/bares" />
        <h1 style={{ margin: 0 }}>Mapa de bares</h1>
        <BarMapView map={data.map} presence={data.presence} products={data.products} checkedIn={data.checkedIn} giftsAvailable={data.giftsAvailable} />
      </div>
    </div>
  );
}
