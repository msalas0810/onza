"use client";
import { LocateFixed } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { distanceKm } from "@/features/catalog/proximity";
import type { AvatarMe } from "@/features/game/types";
import { CountryMap, type Marker } from "@/features/map/country-map";
import { insideCostaRica, type LatLon } from "@/features/map/projection";
import { PresenceCard, type PresenceVenue } from "@/features/social-ui/presence-card";
import { activityLevelLabel, type SocialOverview } from "../types";

export type MapVenue = PresenceVenue & {
  slug: string;
  latitude: number | null;
  longitude: number | null;
  open: boolean;
  /** 0 = sin movimiento visible (menos de 5 personas, o nadie). */
  level: 0 | 1 | 2 | 3;
};

type Location = { kind: "off" } | { kind: "locating" } | { kind: "on"; at: LatLon } | { kind: "failed"; message: string };

/** Mapa + «Estoy acá». La ubicación del teléfono es opcional: solo dibuja el punto y sugiere el local más cercano. */
export function SocialMap({
  venues,
  signedIn,
  initialVenue,
}: {
  venues: readonly MapVenue[];
  /** null: sin cuenta de consumidor (o el servicio social no respondió); el mapa se ve igual. */
  signedIn: { checkin: SocialOverview["checkin"]; avatarPresence: AvatarMe["presence"] } | null;
  initialVenue: string | null;
}) {
  const open = venues.filter((v) => v.open);
  const [selected, setSelected] = useState<string | null>(venues.some((v) => v.id === initialVenue) ? initialVenue : null);
  const [location, setLocation] = useState<Location>({ kind: "off" });
  const placed = venues.filter((v): v is MapVenue & { latitude: number; longitude: number } => v.latitude !== null && v.longitude !== null);
  const markers: Marker[] = placed.map((v) => ({ id: v.id, name: v.name, latitude: v.latitude, longitude: v.longitude, level: v.level }));
  const venue = venues.find((v) => v.id === selected) ?? null;
  const active = venues.filter((v) => v.level > 0);

  function locate() {
    if (!navigator.geolocation) return setLocation({ kind: "failed", message: "Este navegador no ofrece ubicación." });
    setLocation({ kind: "locating" });
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        // Solo en memoria: la posición no se guarda ni se envía.
        const at = { latitude: coords.latitude, longitude: coords.longitude };
        if (!(coords.accuracy <= 1000)) return setLocation({ kind: "failed", message: "La ubicación es demasiado imprecisa." });
        if (!insideCostaRica(at)) return setLocation({ kind: "failed", message: "Estás fuera del área de este mapa." });
        setLocation({ kind: "on", at });
        const near = placed
          .filter((v) => v.open)
          .map((v) => ({ id: v.id, km: distanceKm(at, v) }))
          .sort((a, b) => a.km - b.km)[0];
        if (near && near.km <= 0.5) setSelected(near.id);
      },
      (error) =>
        setLocation({
          kind: "failed",
          message: error.code === 1 ? "No diste permiso de ubicación. El mapa funciona igual: elegí el local." : "No pudimos obtener tu ubicación.",
        }),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  }

  return (
    <div className="sx-stack">
      <CountryMap markers={markers} selected={selected} onSelect={setSelected} me={location.kind === "on" ? location.at : null} />

      <div className="sx-stack sx-tight">
        {location.kind === "on" ? (
          <button type="button" className="sx-btn sx-btn-ghost" onClick={() => setLocation({ kind: "off" })}>
            <LocateFixed size={16} aria-hidden="true" />
            Ocultar mi punto
          </button>
        ) : (
          <button type="button" className="sx-btn sx-btn-ghost" disabled={location.kind === "locating"} onClick={locate}>
            <LocateFixed size={16} aria-hidden="true" />
            {location.kind === "locating" ? "Buscando…" : "Ver dónde estoy"}
          </button>
        )}
        <p className="sx-muted sx-xs" role="status" style={{ margin: 0 }}>
          {location.kind === "failed" ? location.message : "Opcional. Tu punto se dibuja solo en este teléfono: no se envía ni se guarda."}
        </p>
      </div>

      {placed.length === 0 && (
        <p className="sx-note">Ningún local cargó su ubicación todavía. La administración de cada local la agrega en Perfil.</p>
      )}

      {venue && (
        <article className="sx-card sx-row sx-wrap" aria-label={`Local elegido: ${venue.name}`}>
          <span className="sx-grow">
            <strong>{venue.name}</strong>
            <span className="sx-muted sx-sm sx-block">
              {[venue.zone, venue.open ? null : "Cerrado ahora", venue.level ? activityLevelLabel[venue.level] : null].filter(Boolean).join(" · ")}
            </span>
          </span>
          <Link className="sx-btn sx-btn-ghost sx-btn-sm" href={`/v/${venue.slug}`}>
            Ver el menú
          </Link>
        </article>
      )}

      <section className="sx-stack sx-tight" aria-labelledby="movement-t">
        <h2 id="movement-t" className="sx-h">
          Movimiento ahora
        </h2>
        {active.length ? (
          <ul className="sx-list">
            {active.map((v) => (
              <li key={v.id}>
                <button type="button" className="sx-card sx-row crmap-row" onClick={() => setSelected(v.id)} aria-pressed={selected === v.id}>
                  <span className="sx-grow">
                    <strong>{v.name}</strong>
                    <span className="sx-muted sx-sm sx-block">{v.zone}</span>
                  </span>
                  <span className="sx-pill sx-pill-accent">{activityLevelLabel[v.level as 1 | 2 | 3]}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="sx-muted sx-sm" style={{ margin: 0 }}>
            Todavía no hay movimiento visible. Un local aparece cuando 5 o más personas marcan «Estoy acá»; nunca se muestran nombres ni
            cantidades.
          </p>
        )}
      </section>

      {signedIn && (
        <PresenceCard
          checkin={signedIn.checkin}
          venues={open}
          avatarPresence={signedIn.avatarPresence}
          venueId={selected}
          onVenueChange={setSelected}
        />
      )}
    </div>
  );
}
