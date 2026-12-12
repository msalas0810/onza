import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeftRight } from "lucide-react";
import { BrandMark, buttonClass } from "./primitives";
import { ConnectionBanner } from "./connection-banner";
import { LogoutButton } from "@/features/account/components/account-actions";
import {
  roleLabel,
  type StaffPerson,
} from "@/features/team/server/staff-context";

/**
 * Marco del portal del equipo: ningún enlace de acá lleva al área de clientes. Muestra el local, la persona y su rol, y
 * un aviso persistente cuando el dispositivo pierde la conexión.
 */
export function StaffShell({
  venue,
  person,
  canSwitch = false,
  wide = true,
  logout = true,
  section,
  children,
}: {
  venue?: { id: string; name: string };
  person: StaffPerson;
  canSwitch?: boolean;
  wide?: boolean;
  /** La barra mueve «Salir» a sus Ajustes para que la cabecera quede compacta. */
  logout?: boolean;
  /** Pantallas operativas del local (barra, caja, cocina): muestra el cambio entre ellas. Cada página decide el acceso. */
  section?: "barra" | "caja" | "mesas" | "kds";
  children: ReactNode;
}) {
  return (
    <>
      <header className="shdr">
        <Link
          className="brand"
          href={canSwitch || !venue ? "/equipo/locales" : `/staff/${venue.id}`}
          aria-label="Onza, equipo"
        >
          <BrandMark />
          <span className="eyebrow">Equipo</span>
        </Link>
        <span className="sep" aria-hidden="true" />
        {canSwitch && venue ? (
          // Varias barras: el local actual es también el cambio de local, a un toque y visible en móvil.
          <Link
            className="who who-switch"
            href="/equipo/locales"
            aria-label={`Cambiar de local. Estás en ${venue.name}`}
          >
            <span className="who-text">
              <strong>{venue.name}</strong>
              <span>{`${person.name} · ${roleLabel(person.role)}`}</span>
            </span>
            <ArrowLeftRight size={18} aria-hidden="true" />
          </Link>
        ) : (
          <div className="who">
            <strong>{venue?.name ?? person.name}</strong>
            <span>
              {venue
                ? `${person.name} · ${roleLabel(person.role)}`
                : (person.email ?? roleLabel(person.role))}
            </span>
          </div>
        )}
        <span className="grow" />
        {canSwitch && venue && (
          <Link
            className={buttonClass({
              variant: "quiet",
              size: "sm",
              className: "wide-only",
            })}
            href="/equipo/locales"
          >
            Cambiar de local
          </Link>
        )}
        {logout && <LogoutButton to="/equipo/acceso" label="Salir" compact />}
      </header>
      {section && venue && (
        <nav className="chips staff-ops" aria-label="Pantallas del local">
          {([["barra", "Barra", ""], ["caja", "Caja", "/caja"], ["mesas", "Mesas", "/mesas"], ["kds", "Cocina", "/kds"]] as const).map(([id, label, path]) => (
            <Link key={id} className="chip" href={`/staff/${venue.id}${path}`} aria-current={section === id ? "page" : undefined}>{label}</Link>
          ))}
        </nav>
      )}
      <ConnectionBanner message="Sin conexión. Las acciones quedan en pausa hasta reconectar; nada se envía a ciegas." />
      <div className={`page ${wide ? "operations" : "narrow"}`}>{children}</div>
    </>
  );
}
