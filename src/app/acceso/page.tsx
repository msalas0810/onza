import Link from "next/link";
import { portalHref } from "@/lib/portal-links";
import { googleClientId } from "@/lib/auth/google-config";
import { AuthForm, type AuthMode } from "@/features/account/components/auth-form";
import { guestOrdersAllowed, safeNext } from "@/lib/access-policy";
import { AccessScreen } from "./access-screen";
import { GuestEntry } from "@/features/account/components/guest-entry";
import { phoneLoginEnabled } from "@/lib/auth/phone-server";
import { appleLoginEnabled } from "@/lib/auth/apple-config";
import { OnzaLogo } from "@/components/ui/brand";
import { Notice, buttonClass } from "@/components/ui/primitives";
import { getVenue } from "@/features/catalog/server/queries";
import { listSpots } from "@/features/delivery/server/queries";
import { spotText } from "@/features/delivery/types";
import styles from "./access.module.css";
export const dynamic = "force-dynamic";

/**
 * Si el destino es un local (QR o enlace directo), se nombra: «Después entrás a Picnic · Mesa 7». Solo lee el catálogo
 * público; si no se puede leer, la pantalla sigue igual sin el nombre.
 */
async function destinationVenue(destination: string) {
  const match = /^\/v\/([a-z0-9-]+)(?:\/|\?|$)/i.exec(destination);
  if (!match) return null;
  try {
    const venue = await getVenue(match[1]);
    if (venue.demo_listed === false) return null;
    const spotId = new URL(destination, "http://onza.local").searchParams.get("spot");
    const spot = spotId ? (await listSpots(venue.id).catch(() => [])).find((s) => s.id === spotId && s.enabled) : undefined;
    return { name: venue.name, spot: spot ? spotText({ spot_label: spot.label, spot_area: spot.area }) : null };
  } catch {
    return null;
  }
}

const SECTIONS: Record<string, string> = {
  juego: "el juego",
  amigos: "Amigos",
  actividad: "Actividad",
  tienda: "la tienda",
  avatar: "tu avatar",
  ranking: "el ranking",
  historias: "las historias",
  cuenta: "tu cuenta",
};
/** Nombre de la sección que pidió el invitado, a partir del destino («/juego» → «el juego»). */
function accountSection(destination: string) {
  const first = destination.split(/[/?#]/)[1] ?? "";
  return SECTIONS[first] ?? "esta sección";
}
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; cuenta?: string; modo?: string }>;
}) {
  const { next, error, cuenta, modo } = await searchParams;
  const initialMode: AuthMode = modo === "crear" || modo === "entrar" ? modo : error ? "entrar" : "inicio";
  const destination = safeNext(next);
  const guests = guestOrdersAllowed();
  // Invitado que tocó una sección de cuenta: se le dice cuál y puede volver a explorar (no a esa misma pantalla).
  const section = accountSection(destination);
  // Un invitado que entra desde una sección de cuenta vuelve a explorar, no a esa sección (que lo devolvería acá).
  const guestNext = section === "esta sección" ? destination : "/";
  const venue = await destinationVenue(destination);
  const message = error
    ? "El enlace venció o ya se usó. Intentá de nuevo."
    : cuenta
      ? `Para usar ${section} necesitás una cuenta. Tu carrito y tus pedidos te acompañan.`
      : undefined;
  return (
    <AccessScreen>
      <div className={styles.content}>
        <section className={styles.hero} aria-labelledby="access-title">
          <OnzaLogo size="hero" className={styles.brand} />
          <h1 id="access-title" className={styles.title}>
            Pedí tu ronda.
            <br />
            Retirá en la barra.
          </h1>
        </section>
        <div className={styles.actions}>
          {message && (
            <>
              <Notice tone="warning">{message}</Notice>
              {cuenta && (
                <Link className={buttonClass({ variant: "secondary" })} href="/">
                  Volver a explorar
                </Link>
              )}
            </>
          )}
          {venue ? (
            <p className={styles.benefit} data-destination="venue">
              Después entrás directo a <strong>{venue.name}</strong>
              {venue.spot ? ` · ${venue.spot}` : ""}
            </p>
          ) : (
            <p className={styles.benefit}>Con tu cuenta acumulás puntos y ves tus pedidos en cualquier teléfono</p>
          )}
          <AuthForm
            next={destination}
            initialMode={initialMode}
            googleClientId={googleClientId()}
            appleLogin={appleLoginEnabled()}
            phoneLogin={phoneLoginEnabled()}
          />
          {guests && (
            <div className={styles.guest}>
              <GuestEntry next={guestNext} />
            </div>
          )}
          <p className={styles.legal}>
            Al continuar aceptás las <Link href="/policies">condiciones</Link> y
            la <Link href="/policies">política de privacidad</Link>.
            <br />
            Solo mayores de 18 años.
          </p>
          <p className={styles.staff}>
            <Link href={portalHref("negocios", "/equipo/acceso")}>
              ¿Sos personal?
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
              >
                <path d="M4 12h15m-6-6 6 6-6 6" />
              </svg>
            </Link>
          </p>
        </div>
      </div>
    </AccessScreen>
  );
}
