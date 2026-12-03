import Link from "next/link";
import { MapPin } from "lucide-react";
import { ErrorState } from "@/components/ui/primitives";
import { getVenues } from "@/features/catalog/server/queries";
import { getAvatarMe } from "@/features/game/server/game-service";
import { SocialMap, type MapVenue } from "@/features/social/components/social-map";
import { getSocialOverview, getVenueActivity } from "@/features/social/server/social-service";
import { SocialNav } from "@/features/social-ui/nav";
import { formatClock } from "@/lib/clock";
import { errorMessage } from "@/lib/errors";
import "@/features/social-ui/social-ui.css";

export const dynamic = "force-dynamic";

async function load() {
  const [venues, activity, account] = await Promise.all([
    getVenues(),
    // Sin movimiento o sin permiso, el mapa de locales se muestra igual.
    getVenueActivity().catch(() => []),
    // Solo cuentas de consumidor: para el equipo o una sesión sin perfil no hay «Estoy acá» ni amistades.
    Promise.all([getSocialOverview(), getAvatarMe()]).catch(() => null),
  ]);
  const level = new Map(activity.map((a) => [a.venueId, a.level]));
  const map: MapVenue[] = venues.map((v) => ({
    id: v.id,
    name: v.name,
    slug: v.slug,
    zone: v.zone ?? "",
    latitude: v.latitude,
    longitude: v.longitude,
    open: v.open_state === "open",
    level: level.get(v.id) ?? 0,
  }));
  return { map, overview: account?.[0] ?? null, me: account?.[1] ?? null };
}

export default async function MapPage({ searchParams }: { searchParams: Promise<{ local?: string }> }) {
  const { local } = await searchParams;
  let data: Awaited<ReturnType<typeof load>> | { error: string };
  try {
    data = await load();
  } catch (error) {
    data = { error: errorMessage(error) };
  }
  const sharing = "error" in data ? [] : (data.overview?.friends ?? []).flatMap((f) => (f.venue ? [{ ...f, venue: f.venue }] : []));

  return (
    <div className="page sx">
      <div className="sx-stack">
        <SocialNav current="/actividad" />
        <h1 style={{ margin: 0 }}>Costa Rica</h1>
        {"error" in data ? (
          <ErrorState message={data.error} />
        ) : (
          <>
            <SocialMap
              venues={data.map}
              signedIn={data.overview && data.me ? { checkin: data.overview.checkin, avatarPresence: data.me.presence } : null}
              initialVenue={local ?? data.overview?.checkin?.venueId ?? null}
            />
            {data.overview && (
              <section className="sx-stack sx-tight" aria-labelledby="friends-here">
                <h2 id="friends-here" className="sx-h">
                  Tus amistades
                </h2>
                {sharing.length ? (
                  <ul className="sx-list">
                    {sharing.map((f) => (
                      <li className="sx-card" key={f.id}>
                        <strong>{f.name}</strong> <span className="sx-muted">@{f.username}</span>
                        <Link className="friend-venue t-label sx-block" href={`/v/${f.venue.slug}`}>
                          <MapPin size={14} aria-hidden="true" />
                          {f.venue.name}, hasta las {formatClock(f.venue.expiresAt)}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="sx-muted sx-sm" style={{ margin: 0 }}>
                    Ninguna amistad comparte su local ahora. <Link href="/amigos">Ir a Amigos</Link>
                  </p>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
