"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Notice, ButtonLink } from "@/components/ui/primitives";
import type { TrashRow } from "../admin-types";
import { formatDate } from "../types";
import { usePlatformApi } from "./platform-api";
import { ConfirmAction } from "./common";
import { purgeOrg, purgeVenue, restoreDeleted, restoreOrgs, restoreVenues } from "./negocios-actions";
import styles from "./platform.module.css";

export type TrashVenue = { id: string; name: string; slug: string; organization: string | null };
export type TrashOrg = { id: string; name: string; slug: string; venues: number };

/**
 * Papelera única. Tres grupos, de lo más fácil de recuperar a lo menos:
 *  1. Locales archivados y empresas cerradas: se restauran de un clic, conservan todo.
 *  2. Eliminados definitivamente: el historial guarda su contenido y se pueden restaurar mientras sea posible.
 * Borrar para siempre pide escribir el nombre y solo procede si el sistema lo permite (sin pedidos, empresa sin locales).
 */
export function TrashPanel({ venues, orgs, deleted }: { venues: TrashVenue[]; orgs: TrashOrg[]; deleted: TrashRow[] }) {
  const api = usePlatformApi();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const nothing = venues.length === 0 && orgs.length === 0 && deleted.length === 0;

  async function run(key: string, fn: () => Promise<{ ok: boolean; message?: string } | string | null>) {
    setBusy(key);
    setError("");
    const r = await fn();
    setBusy(null);
    const failure = r === null ? "" : typeof r === "string" ? r : r.ok ? "" : (r.message ?? "No se pudo completar.");
    if (failure) setError(failure);
    else router.refresh();
  }

  if (nothing)
    return (
      <div className={styles.card}>
        <h2 style={{ marginTop: 0 }}>La papelera está vacía</h2>
        <p className={styles.muted}>Lo que elimine desde Empresas y locales aparece aquí, y se puede restaurar con un clic.</p>
      </div>
    );
  return (
    <div className={styles.stack}>
      {error && <Notice tone="danger" title="No se pudo completar">{error}</Notice>}

      <section className={styles.stack} aria-label="Locales archivados">
        <h2 style={{ margin: 0 }}>Locales ({venues.length})</h2>
        <p className={styles.muted} style={{ margin: 0 }}>Archivados: no se ven ni reciben pedidos. Conservan personal, menú, plano y pedidos.</p>
        {venues.length === 0 && <p className={styles.muted}>No hay locales en la papelera.</p>}
        {venues.map((v) => (
          <div key={v.id} className={styles.card}>
            <div className={styles.actions} style={{ justifyContent: "space-between" }}>
              <div><strong>{v.name}</strong><br /><span className={styles.muted}>{v.organization ?? "Sin empresa"} · /{v.slug}</span></div>
              <div className={styles.actions}>
                <Button size="sm" loading={busy === `v${v.id}`} onClick={() => run(`v${v.id}`, () => restoreVenues(api, [{ id: v.id, name: v.name }]))}>Restaurar</Button>
                <ButtonLink variant="secondary" size="sm" href={`/admin/establecimientos/${v.id}`}>Ver</ButtonLink>
              </div>
            </div>
            <div style={{ marginTop: 8 }}>
              <ConfirmAction label="Borrar para siempre" title={`Borrar «${v.name}» para siempre`} danger requireText={v.slug}
                description="Solo se puede si no tiene pedidos. Se borran su personal y su plano (no se pueden recuperar); su menú sí queda en «Eliminados definitivamente»."
                onConfirm={async ({ typed }) => {
                  const failure = await purgeVenue(api, v, typed);
                  if (!failure) router.refresh();
                  return failure;
                }} />
            </div>
          </div>
        ))}
      </section>

      <section className={styles.stack} aria-label="Empresas cerradas">
        <h2 style={{ margin: 0 }}>Empresas ({orgs.length})</h2>
        <p className={styles.muted} style={{ margin: 0 }}>Cerradas: no operan. Sus locales, personal y datos siguen intactos.</p>
        {orgs.length === 0 && <p className={styles.muted}>No hay empresas en la papelera.</p>}
        {orgs.map((o) => (
          <div key={o.id} className={styles.card}>
            <div className={styles.actions} style={{ justifyContent: "space-between" }}>
              <div><strong>{o.name}</strong><br /><span className={styles.muted}>/{o.slug} · {o.venues} {o.venues === 1 ? "local" : "locales"}</span></div>
              <div className={styles.actions}>
                <Button size="sm" loading={busy === `o${o.id}`} onClick={() => run(`o${o.id}`, () => restoreOrgs(api, [{ id: o.id, name: o.name }]))}>Restaurar</Button>
                <ButtonLink variant="secondary" size="sm" href={`/admin/empresas/${o.id}`}>Ver</ButtonLink>
              </div>
            </div>
            <div style={{ marginTop: 8 }}>
              <ConfirmAction label="Borrar para siempre" title={`Borrar «${o.name}» para siempre`} danger requireText={o.slug}
                description={o.venues > 0 ? "No se puede mientras tenga locales: primero bórrelos para siempre o muévalos a otra empresa." : "Se borra la empresa. Queda registrado en la auditoría."}
                onConfirm={async ({ typed }) => {
                  const failure = await purgeOrg(api, o, typed);
                  if (!failure) router.refresh();
                  return failure;
                }} />
            </div>
          </div>
        ))}
      </section>

      <section className={styles.stack} aria-label="Eliminados definitivamente">
        <h2 style={{ margin: 0 }}>Eliminados definitivamente ({deleted.length})</h2>
        <p className={styles.muted} style={{ margin: 0 }}>Ya no existen, pero el historial guardó su contenido. Se restauran enteros mientras el registro del que dependen siga existiendo.</p>
        {deleted.length === 0 && <p className={styles.muted}>No hay eliminados definitivamente.</p>}
        {deleted.slice(0, 50).map((d) => (
          <div key={d.id} className={styles.card}>
            <div className={styles.actions} style={{ justifyContent: "space-between" }}>
              <div><strong>{d.title}</strong><br /><span className={styles.muted}>{d.label} · {formatDate(d.at)} · {d.actor_email ?? "Sistema"}</span></div>
              <div className={styles.actions}>
                {d.restorable && <Button size="sm" loading={busy === `d${d.id}`} onClick={() => run(`d${d.id}`, () => restoreDeleted(api, { versionId: d.id, title: d.title }))}>Restaurar</Button>}
                <ButtonLink variant="secondary" size="sm" href={`/admin/historial/${d.id}`}>Ver detalle</ButtonLink>
              </div>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
