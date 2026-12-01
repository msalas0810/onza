"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Button, Notice, TextField } from "@/components/ui/primitives";
import type { DraftRow, VersionDetail } from "../admin-types";
import { formatDate } from "../types";
import { usePlatformApi } from "./platform-api";
import styles from "./platform.module.css";

type Conflict = { field: string; current: unknown; expected: unknown; target: unknown };
type RestoreResult = { ok: boolean; error?: string; versionId?: number; conflicts?: Conflict[] };

const show = (v: unknown) => (v === undefined ? "—" : v === null ? "vacío" : typeof v === "object" ? JSON.stringify(v, null, 1) : String(v));
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** Campos internos que no aportan al comparador. */
const HIDDEN = new Set(["created_by"]);

/**
 * Comparador y restauración. Muestra, campo por campo, el valor anterior, el posterior y el actual. Se puede restaurar todo o solo
 * los campos marcados, hacia atrás (deshacer) o hacia adelante (rehacer). Todo pasa por el servidor: motivo obligatorio, segundo
 * factor y detección de conflictos si el registro cambió después.
 */
export function VersionCompare({ version: v }: { version: VersionDetail }) {
  const api = usePlatformApi();
  const router = useRouter();
  const frozen = useMemo(() => new Set(v.frozen), [v.frozen]);
  const restorableFields = v.changed.filter((f) => !frozen.has(f));
  const [picked, setPicked] = useState<Set<string>>(() => new Set(restorableFields));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [conflicts, setConflicts] = useState<{ side: "before" | "after"; list: Conflict[] } | null>(null);

  const keys = useMemo(() => {
    const all = new Set([...Object.keys(v.old_row ?? {}), ...Object.keys(v.new_row ?? {}), ...Object.keys(v.current_row ?? {})]);
    const list = [...all].filter((k) => !HIDDEN.has(k));
    // Primero los campos que cambiaron en esta versión.
    return list.sort((a, b) => Number(v.changed.includes(b)) - Number(v.changed.includes(a)) || a.localeCompare(b));
  }, [v]);

  async function restore(side: "before" | "after", force = false) {
    setBusy(true);
    setError("");
    const r = await api.command<RestoreResult>({
      command: "history_restore", versionId: v.id, side, reason: reason.trim(), force,
      fields: v.op === "update" ? [...picked] : undefined,
    });
    setBusy(false);
    if (!r.ok) return setError(r.message);
    if (!r.result.ok && r.result.error === "VERSION_CONFLICT") return setConflicts({ side, list: r.result.conflicts ?? [] });
    setConflicts(null);
    if (r.result.versionId) router.push(`/admin/historial/${r.result.versionId}`);
    else router.refresh();
  }

  const isDelete = v.op === "delete";
  const deletedAndGone = isDelete && v.current_row === null;
  const reasonOk = reason.trim().length >= 5;

  return (
    <div className={styles.stack}>
      <div className={styles.scroll}>
        <table className={`${styles.table} ${styles.diff}`}>
          <thead>
            <tr>
              {v.op === "update" && v.restorable && <th><span className="sr-only">Elegir</span></th>}
              <th>Campo</th><th>Antes</th><th>Después</th><th>Actual</th>
            </tr>
          </thead>
          <tbody>
            {keys.map((k) => {
              const changed = v.changed.includes(k);
              const drift = v.current_row && v.new_row && changed && !same(v.current_row[k], v.new_row[k]);
              return (
                <tr key={k}>
                  {v.op === "update" && v.restorable && (
                    <td>
                      {changed && !frozen.has(k) && (
                        <input type="checkbox" aria-label={`Incluir ${k}`} checked={picked.has(k)} className={styles.check}
                          onChange={(e) => setPicked((p) => { const n = new Set(p); if (e.target.checked) n.add(k); else n.delete(k); return n; })} />
                      )}
                    </td>
                  )}
                  <td><strong>{k}</strong>{frozen.has(k) && changed && <><br /><span className={styles.muted}>se cambia desde su acción</span></>}</td>
                  <td className={changed ? styles.changed : undefined}><span className={styles.code}>{show(v.old_row?.[k])}</span></td>
                  <td className={changed ? styles.changed : undefined}><span className={styles.code}>{show(v.new_row?.[k])}</span></td>
                  <td><span className={styles.code}>{v.current_row ? show(v.current_row[k]) : "—"}</span>{drift && <><br /><span className={styles.badge} data-tone="warn">cambió después</span></>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {!v.restorable && <Notice tone="neutral" title="Solo lectura">Este tipo de registro se corrige desde su módulo, que valida sus reglas (presupuestos emitidos, comisiones, alcance). El historial sirve para revisar qué cambió y quién lo hizo.</Notice>}
      {v.restorable && v.op === "insert" && <Notice tone="neutral" title="Alta">Una alta no se deshace desde el historial: archive o elimine el registro desde su módulo. Si lo elimina, quedará en la papelera.</Notice>}
      {v.restorable && isDelete && !deletedAndGone && <Notice tone="neutral" title="Ya recuperado">El registro existe de nuevo; no está en la papelera.</Notice>}

      {v.restorable && (v.op === "update" || deletedAndGone) && (
        <section className={styles.card}>
          <div className={styles.stack}>
            <strong>{isDelete ? "Recuperar de la papelera" : "Restaurar"}</strong>
            {v.op === "update" && restorableFields.length === 0 && <p className={styles.muted}>Esta versión solo cambió campos que se modifican desde su acción dedicada.</p>}
            <TextField label="Motivo (obligatorio, queda en la auditoría)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
            {error && <Notice tone="danger" title="No se pudo restaurar">{error}</Notice>}
            {conflicts && (
              <Notice tone="warning" title="El registro cambió después de esta versión">
                <ul>{conflicts.list.map((c) => <li key={c.field}><strong>{c.field}</strong>: ahora «{show(c.current)}», se pondría «{show(c.target)}».</li>)}</ul>
                <div className={styles.actions}>
                  <Button type="button" variant="danger" loading={busy} onClick={() => restore(conflicts.side, true)}>Aplicar de todos modos</Button>
                  <Button type="button" variant="secondary" onClick={() => setConflicts(null)}>Cancelar</Button>
                </div>
              </Notice>
            )}
            <div className={styles.actions}>
              {isDelete ? (
                <Button type="button" loading={busy} disabled={!reasonOk} onClick={() => restore("before")}>Recuperar el registro completo</Button>
              ) : (
                <>
                  <Button type="button" loading={busy} disabled={!reasonOk || picked.size === 0} onClick={() => restore("before")}>Volver a los valores de «Antes» ({picked.size})</Button>
                  <Button type="button" variant="secondary" loading={busy} disabled={!reasonOk || picked.size === 0} onClick={() => restore("after")}>Volver a aplicar «Después» ({picked.size})</Button>
                </>
              )}
            </div>
            <p className={styles.muted}>La restauración crea una versión nueva: también se puede deshacer.</p>
          </div>
        </section>
      )}
    </div>
  );
}

const DRAFT_TARGETS: Record<string, { href: string; label: string }> = {
  "wizard:nueva-empresa": { href: "/admin/nueva-empresa", label: "Alta de empresa" },
};

/** Borradores con autoguardado del operador: continuar o descartar. */
export function DraftsList({ drafts }: { drafts: DraftRow[] }) {
  const router = useRouter();
  const [error, setError] = useState("");
  async function discard(key: string) {
    setError("");
    const r = await fetch(`/api/platform-admin/drafts?key=${encodeURIComponent(key)}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) return setError("No se pudo descartar el borrador. Intente de nuevo.");
    router.refresh();
  }
  if (drafts.length === 0) return <p className={styles.muted}>No hay borradores. Los formularios largos (como el alta de empresa) se guardan solos mientras escribe.</p>;
  return (
    <div className={styles.stack}>
      {error && <Notice tone="danger" title="Error">{error}</Notice>}
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead><tr><th>Formulario</th><th>Título</th><th>Guardado</th><th>Acciones</th></tr></thead>
          <tbody>
            {drafts.map((d) => {
              const target = DRAFT_TARGETS[d.key];
              return (
                <tr key={d.key}>
                  <td>{target?.label ?? d.key}</td><td>{d.title ?? "—"}</td><td>{formatDate(d.updated_at)}</td>
                  <td className={styles.actions}>
                    {target && <Link className="btn secondary sm" href={target.href}>Continuar</Link>}
                    <button type="button" className="btn quiet sm" onClick={() => discard(d.key)}>Descartar</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
