"use client";
import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { usePlatformApi } from "./platform-api";
import { notify, pushRedo, pushUndo, takeRedo, takeUndo, type UndoEntry } from "./undo-stack";

export type HistoryProblem = { text: string; versionId?: number };

/** Deshacer y rehacer la última acción de esta pestaña: lo usan el encabezado y el aviso de cambios. Todo pasa por el servidor. */
export function useHistoryActions() {
  const api = usePlatformApi();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<HistoryProblem | null>(null);

  const apply = useCallback(
    async (entry: UndoEntry, side: "before" | "after"): Promise<HistoryProblem | null> => {
      if (entry.inverse) {
        // Acción revertible con comandos: los inversos (o los originales, al rehacer) se ejecutan en orden.
        for (const body of side === "before" ? entry.inverse.undo : entry.inverse.redo) {
          const r = await api.command(body, { track: false });
          if (!r.ok) return { text: r.message };
        }
        return null;
      }
      // Restauración de versiones: deshacer en orden inverso; rehacer, en el orden original.
      const ids = side === "before" ? [...entry.versionIds].reverse() : entry.versionIds;
      for (const versionId of ids) {
        const r = await api.command<{ ok: boolean; error?: string }>(
          { command: "history_restore", versionId, side, reason: side === "before" ? "Deshacer desde el panel" : "Rehacer desde el panel" },
          { track: false },
        );
        if (!r.ok) return { text: r.message, versionId };
        if (!r.result.ok) return { text: "El registro cambió después de esa acción. Revíselo en el comparador antes de revertir.", versionId };
      }
      return null;
    },
    [api],
  );

  const run = useCallback(
    async (kind: "undo" | "redo") => {
      const entry = kind === "undo" ? takeUndo() : takeRedo();
      if (!entry) return;
      setBusy(true);
      setProblem(null);
      const failure = await apply(entry, kind === "undo" ? "before" : "after");
      setBusy(false);
      if (failure) {
        (kind === "undo" ? pushUndo : pushRedo)(entry);
        setProblem(failure);
        notify(failure.text, { tone: "bad" });
        return;
      }
      (kind === "undo" ? pushRedo : pushUndo)(entry);
      notify(`${kind === "undo" ? "Se deshizo" : "Se rehízo"}: ${entry.title}.`, { undoable: kind === "redo" ? true : false });
      router.refresh();
    },
    [apply, router],
  );

  return { run, busy, problem, clearProblem: () => setProblem(null) };
}
