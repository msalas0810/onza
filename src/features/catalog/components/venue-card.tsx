"use client";
import Image from "next/image";
import Link from "next/link";
import type { Venue } from "../server/queries";
import { VenueMark, useCover } from "./venue-parts";
import { formatDistance, venueStatus } from "./venue-status";

export type VenueCardData = Pick<
  Venue,
  "slug" | "name" | "zone" | "cover_url" | "logo_url"
> &
  Partial<
    Pick<
      Venue,
      | "open_state"
      | "paused"
      | "hours"
      | "pickup_label"
      | "cover_focus_x"
      | "cover_focus_y"
    >
  >;
/** Punto focal de la portada (0–100), el mismo para la tarjeta 16:10 y la cabecera 3:2. */
export const coverPosition = (venue: Partial<Pick<Venue, "cover_focus_x" | "cover_focus_y">>) =>
  `${venue.cover_focus_x ?? 50}% ${venue.cover_focus_y ?? 50}%`;

/**
 * Fila de Explorar: ficha cuadrada (la foto de portada o, sin foto utilizable, el monograma del local), nombre, barrio,
 * distancia y horario en una línea, y el estado con su punto («Abierto» verde o «Pausado»). Nunca un rectángulo vacío ni
 * una foto genérica que parezca del local.
 */
export function VenueCard({
  venue,
  preview = false,
  eager = false,
  featured = false,
  distance = null,
}: {
  venue: VenueCardData;
  distance?: number | null;
  /** Vista estática (administración, sistema de diseño): mismo marcado sin navegar. */
  preview?: boolean;
  /** Cargar la portada de inmediato (tarjetas sobre el pliegue) en vez de diferida. */
  eager?: boolean;
  /** El local abierto más cercano. */
  featured?: boolean;
}) {
  const status = venueStatus(venue);
  const cover = useCover(venue.cover_url);
  const zone = venue.zone.trim();
  const className = [
    "vcard",
    featured ? "featured" : "",
    status.closed ? "closed" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const meta = [zone, distance !== null ? formatDistance(distance) : "", status.closed ? "" : status.detail]
    .filter(Boolean)
    .join(" · ");
  const content = (
    <>
      <div className="vcard-cover" data-photo={cover.usable ? "true" : "false"}>
        {cover.usable && (
          <Image
            unoptimized
            fill
            sizes="72px"
            src={cover.usable}
            alt=""
            loading={eager ? "eager" : undefined}
            style={{ objectPosition: coverPosition(venue) }}
            {...cover.props}
          />
        )}
        <span className="vcard-logo">
          <VenueMark venue={venue} large />
        </span>
      </div>
      <div className="vcard-body">
        <div className="grow">
          <h3 className="name">{venue.name}</h3>
          {meta && <div className="meta">{meta}</div>}
        </div>
        <div className="vcard-state">{!status.closed && status.badge}</div>
      </div>
    </>
  );
  return preview || status.closed ? (
    <div className={className}>{content}</div>
  ) : (
    <Link className={className} href={`/v/${venue.slug}`}>
      {content}
    </Link>
  );
}

/** Fila compacta para locales cerrados: atenuada, sin acción y sin badge (el grupo «Cerrados» ya lo dice). */
export function VenueRow({
  venue,
  distance = null,
}: {
  venue: VenueCardData;
  distance?: number | null;
}) {
  const status = venueStatus(venue);
  const meta = [
    venue.zone.trim(),
    distance !== null ? formatDistance(distance) : "",
    status.detail,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className={`vrow ${status.closed ? "closed" : ""}`}>
      <VenueMark venue={venue} />
      <div className="grow">
        <h3>{venue.name}</h3>
        <div className="muted t-label">{meta}</div>
      </div>
      {!status.closed && status.badge}
    </div>
  );
}
