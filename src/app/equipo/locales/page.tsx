import Link from "next/link";
import { portalHref } from "@/lib/portal-links";
import { redirect } from "next/navigation";
import { Store } from "lucide-react";
import { StaffShell } from "@/components/ui/staff-shell";
import {
  EmptyState,
  StatusBadge,
  buttonClass,
} from "@/components/ui/primitives";
import { VenueMark } from "@/features/catalog/components/venue-parts";
import { venueStatus } from "@/features/catalog/components/venue-status";
import {
  personFor,
  roleLabel,
  type StaffRole,
} from "@/features/team/server/staff-context";
import { workingBars } from "@/features/team/staff-entry";
import { serverDb } from "@/lib/supabase/server";
import { ConfigurationState } from "@/components/ui/configuration-state";
import { LogoutButton } from "@/features/account/components/account-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tus locales · Onza equipo" };
export default async function Page() {
  const db = await serverDb();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user || user.is_anonymous)
    redirect("/equipo/acceso?next=%2Fequipo%2Flocales");
  const { data: account } = await db.rpc("current_account");
  const state = account as {
    kind?: string;
    mustChangePassword?: boolean;
  } | null;
  if (state?.kind === "customer") redirect("/sesion-activa?want=equipo");
  if (state?.mustChangePassword) redirect("/equipo/clave");
  const { person: accountPerson } = await personFor(db, user);
  const { data: allMemberships, error } = await db
    .from("memberships")
    .select("venue_id,role");
  // Solo los locales donde esta persona puede trabajar (Empleado o Administrador); la membresía inerte `onza` no cuenta.
  const memberships = workingBars(allMemberships);
  const ids = memberships.map((m) => m.venue_id);
  const { data: venues } = ids.length
    ? await db.from("venues").select("*").in("id", ids).order("name")
    : { data: [] };
  const { data: platform } = await db.rpc("has_platform_access");
  // Sin local elegido, personFor cae en el rol `onza`; el aviso «Modo administrativo» solo corresponde a quien tiene
  // acceso de plataforma, no a un empleado con varias barras.
  const person = platform
    ? accountPerson
    : {
        ...accountPerson,
        role: (memberships[0]?.role ?? "bartender") as StaffRole,
      };
  if (error)
    return (
      <StaffShell person={person}>
        <ConfigurationState error={error} />
      </StaffShell>
    );
  return (
    <StaffShell person={person}>
      <div className="venue-pick-page">
        <div className="page-head">
          <h1 className="t-title">Tus locales</h1>
          <p className="muted">Elegí dónde vas a trabajar.</p>
        </div>
        {venues && venues.length > 0 ? (
          <div className="stack">
            {venues.map((venue) => {
              const role = memberships.find((m) => m.venue_id === venue.id)
                ?.role as StaffRole;
              const status = venueStatus(venue);
              const admin = role === "admin" || role === "onza";
              return (
                <article className="venue-pick" key={venue.id}>
                  <div
                    className="venue-pick-cover"
                    data-photo={venue.cover_url ? "true" : "false"}
                  >
                    {venue.cover_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={venue.cover_url} alt="" loading="lazy" />
                    )}
                    <span className="vcard-logo">
                      <VenueMark venue={venue} large />
                    </span>
                  </div>
                  <div className="venue-pick-body">
                    <div className="venue-pick-info" data-venue-info>
                      <strong>{venue.name}</strong>
                      <div className="venue-pick-meta">
                        <StatusBadge plain>{roleLabel(role)}</StatusBadge>
                        {status.badge}
                      </div>
                    </div>
                    <div className="venue-pick-actions">
                      <Link
                        className={buttonClass({ block: true })}
                        href={`/staff/${venue.id}`}
                      >
                        Abrir barra
                      </Link>
                      {admin && (
                        <Link
                          className={buttonClass({
                            variant: "secondary",
                            block: true,
                          })}
                          href={`/admin/${venue.id}`}
                        >
                          Administrar
                        </Link>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={Store}
            title="Tu acceso está pendiente"
            action={
              <LogoutButton
                to="/equipo/acceso"
                label="Salir y probar con otra cuenta"
              />
            }
          >
            Todavía no tenés ninguna barra asignada
            {person.email ? (
              <>
                {" "}
                con <strong>{person.email}</strong>
              </>
            ) : null}
            .
            <br />
            Para trabajar, el administrador de tu local tiene que invitarte
            desde Administración → Equipo, con este mismo correo. Cuando lo
            haga, volvé a entrar.
          </EmptyState>
        )}
        {platform && (
          <div style={{ marginTop: 24 }}>
            <Link
              className={buttonClass({ variant: "quiet" })}
              href={portalHref("admin", "/admin")}
            >
              Ir al Mega Admin
            </Link>
          </div>
        )}
      </div>
    </StaffShell>
  );
}
