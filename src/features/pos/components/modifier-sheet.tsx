"use client";
import { useState } from "react";
import { Sheet } from "@/components/ui/sheet";
import { Button, Notice, TextField } from "@/components/ui/primitives";
import { formatCrc } from "@/lib/format";
import type { ModifierGroup } from "../types";
import styles from "./pos.module.css";

export type ModifierChoice = { modifierIds: string[]; note?: string };

/** Mínimo y máximo por grupo: la pantalla ayuda a elegir; la base vuelve a validar y pone el precio. */
export function groupProblem(group: ModifierGroup, picked: string[]) {
  const n = group.options.filter((o) => picked.includes(o.id)).length;
  if (n < group.minSelect) return group.minSelect === 1 ? "Elegí una opción." : `Elegí al menos ${group.minSelect}.`;
  if (n > group.maxSelect) return `Máximo ${group.maxSelect}.`;
  return null;
}

/** Elegir modificadores (tamaño, término, extras) y una nota para cocina antes de agregar el producto. */
export function ModifierSheet({
  open,
  product,
  groups,
  busy,
  onClose,
  onConfirm,
}: {
  open: boolean;
  product: { name: string; priceMinor: number } | null;
  groups: ModifierGroup[];
  busy: boolean;
  onClose: () => void;
  onConfirm: (choice: ModifierChoice) => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const delta = groups.flatMap((g) => g.options).filter((o) => picked.includes(o.id)).reduce((a, o) => a + o.priceDeltaMinor, 0);
  const problems = groups.map((g) => groupProblem(g, picked));
  const valid = problems.every((p) => p === null);
  const reset = () => { setPicked([]); setNote(""); setTried(false); };
  function toggle(group: ModifierGroup, id: string) {
    setPicked((cur) => {
      if (cur.includes(id)) return cur.filter((x) => x !== id);
      const inGroup = group.options.map((o) => o.id);
      // Un grupo de una sola opción funciona como radio: elegir otra reemplaza la anterior.
      if (group.maxSelect === 1) return [...cur.filter((x) => !inGroup.includes(x)), id];
      if (cur.filter((x) => inGroup.includes(x)).length >= group.maxSelect) return cur;
      return [...cur, id];
    });
  }
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => { if (!next) { reset(); onClose(); } }}
      title={product ? `Agregar ${product.name}` : "Agregar"}
      description={product ? `${formatCrc(product.priceMinor + delta)} por unidad` : undefined}
      cancel="Cancelar"
      actions={
        <Button block loading={busy} onClick={() => { setTried(true); if (!valid) return; onConfirm({ modifierIds: picked, note: note.trim() || undefined }); reset(); }}>
          Agregar a la cuenta
        </Button>
      }
    >
      <div className="stack">
        {tried && !valid && <Notice tone="warning" title="Falta elegir">Revisá los grupos marcados.</Notice>}
        {groups.map((g, i) => (
          <fieldset key={g.id} className={styles.modGroup} aria-describedby={`mod-${g.id}-hint`}>
            <legend>{g.name}</legend>
            <p id={`mod-${g.id}-hint`} className="muted t-label">
              {g.minSelect > 0 ? (g.minSelect === g.maxSelect ? `Obligatorio: ${g.minSelect}` : `Entre ${g.minSelect} y ${g.maxSelect}`) : `Opcional, hasta ${g.maxSelect}`}
              {tried && problems[i] ? ` · ${problems[i]}` : ""}
            </p>
            <div className={styles.modOptions}>
              {g.options.map((o) => (
                <label key={o.id} className={styles.modOption} data-disabled={!o.available || undefined}>
                  <input type={g.maxSelect === 1 ? "radio" : "checkbox"} name={`mod-${g.id}`} checked={picked.includes(o.id)} disabled={!o.available}
                    onChange={() => toggle(g, o.id)} onClick={(e) => { if (g.maxSelect === 1 && picked.includes(o.id)) { e.preventDefault(); toggle(g, o.id); } }} />
                  <span>{o.name}</span>
                  <span className="muted">{!o.available ? "Agotado" : o.priceDeltaMinor ? `+${formatCrc(o.priceDeltaMinor)}` : ""}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <TextField label="Nota para cocina (opcional)" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
      </div>
    </Sheet>
  );
}
