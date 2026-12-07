import Link from "next/link";
import { ErrorState } from "@/components/ui/primitives";
import { errorMessage } from "@/lib/errors";
import { getBarMap, getPresence } from "@/features/game/server/game-service";
import { getGifts, getSocialOverview } from "@/features/social/server/social-service";
import { BarMapView } from "@/features/social-ui/bar-map";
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
        <div className="page-head"><h1>Explorar</h1></div>
        <ErrorState message={errorMessage(error)} />
      </div>
    );
  }
  const discovered = data.map.venues.filter((v) => v.unlocked);
  const locked = data.map.venues.filter((v) => !v.unlocked);
  return (
    <div className="page sx">
      <div className="sx-stack">
        <h1 style={{ margin: 0 }}>Explorar</h1>
        <BarMapView map={data.map} presence={data.presence} products={data.products} checkedIn={data.checkedIn} giftsAvailable={data.giftsAvailable} />
        <section className="sx-stack sx-tight" aria-labelledby="disc-t">
          <h2 id="disc-t" className="sx-h">Descubiertos</h2>
          {discovered.length === 0 ? <p className="sx-empty">Todavía no descubriste bares.</p> : (
            <ul className="sx-list">
              {discovered.map((v) => <li key={v.venueId} className="sx-person"><span className="sx-grow"><strong>{v.name}</strong><span className="sx-muted sx-xs">{v.zone}</span></span><span className="sx-pill sx-pill-ok">{v.visits} visitas</span></li>)}
            </ul>
          )}
          <h2 className="sx-h">Por desbloquear</h2>
          {locked.length === 0 ? <p className="sx-empty">Descubriste todos los bares.</p> : (
            <ul className="sx-list">
              {locked.map((v) => <li key={v.venueId} className="sx-person" style={{ opacity: 0.7 }}><span className="sx-grow"><strong>Bar por descubrir</strong><span className="sx-muted sx-xs">{v.zone}</span></span><span className="sx-pill">Pedí ahí</span></li>)}
            </ul>
          )}
          <Link className="sx-muted sx-sm" href="/juego">Ver tu ranking en Juego</Link>
        </section>
      </div>
    </div>
  );
}
