import { ButtonLink } from "@/components/ui/primitives";
import type { PanelOrg } from "../types";
import styles from "./platform.module.css";

/** Pide elegir un local con un toque por local (en vez de mandar a buscar la barra lateral). */
export function VenuePicker({ org, path, what }: { org: PanelOrg; path: string; what: string }) {
  if (org.venues.length === 0) return <p className={styles.muted}>Esta empresa todavía no tiene locales. Cree el primero desde Mega Admin o pídaselo a quien administra la plataforma.</p>;
  return (
    <section aria-label="Elegir local">
      <p>Elija el local para {what}:</p>
      <div className="stack">
        {org.venues.map((v) => (
          <ButtonLink key={v.id} variant="secondary" href={`${path}?empresa=${org.organization_id}&local=${v.id}`}>{v.name}</ButtonLink>
        ))}
      </div>
    </section>
  );
}
