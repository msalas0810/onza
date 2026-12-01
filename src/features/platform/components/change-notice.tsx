"use client";
import Link from "next/link";
import { dismissNotice, useNotice, useUndoState } from "./undo-stack";
import { useHistoryActions } from "./use-history-actions";
import styles from "./platform.module.css";

/**
 * Aviso persistente bajo el encabezado: dice qué pasó y ofrece Deshacer y la papelera. No desaparece solo (un aviso que se va solo
 * deja a la persona sin saber si pudo corregir). Lo reemplaza la siguiente acción o lo cierra el botón.
 */
export function ChangeNotice() {
  const notice = useNotice();
  const { undo } = useUndoState();
  const { run, busy } = useHistoryActions();
  if (!notice) return null;
  const canUndo = notice.undoable && undo.length > 0;
  return (
    <div className={styles.changeBar} data-tone={notice.tone} role="status" aria-live="polite">
      <span className={styles.changeText}>{notice.text}</span>
      <div className={styles.actions}>
        {canUndo && <button type="button" className="btn sm" disabled={busy} onClick={() => run("undo")}>Deshacer</button>}
        {notice.link && <Link className="btn secondary sm" href={notice.link.href}>{notice.link.label}</Link>}
        {notice.trash && <Link className="btn secondary sm" href="/admin/negocios?tab=papelera">Ver papelera</Link>}
        <button type="button" className="btn quiet sm" onClick={dismissNotice}>Cerrar</button>
      </div>
    </div>
  );
}
