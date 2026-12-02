"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { AvatarView } from "@/features/game/components/avatar-view";
import type { AvatarCard } from "@/features/game/types";

/** Hoja inferior accesible: foco atrapado, Escape y título. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="sx-scrim" />
        <Dialog.Content className="sx-sheet sx" aria-describedby={undefined}>
          <div className="sx-sheet-head">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close className="sx-sheet-x" aria-label="Cerrar"><X size={20} aria-hidden="true" /></Dialog.Close>
          </div>
          <div className="sx-sheet-body">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function Note({ tone = "neutral", children }: { tone?: "neutral" | "ok" | "danger" | "warn"; children: ReactNode }) {
  return <div className="sx-note" data-tone={tone} role={tone === "danger" ? "alert" : "status"}>{children}</div>;
}

export function Meter({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  return <div className="sx-meter" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}><span style={{ width: `${pct}%` }} /></div>;
}

export type RankRow = { id: string; me: boolean; value: number; avatar: AvatarCard; sub?: string };
const ROW = 72;
/** Ranking con posiciones animadas: cada fila se traslada a su lugar cuando cambia el orden. */
export function RankList({ rows, unit, empty }: { rows: RankRow[]; unit: string; empty: string }) {
  const order = rows.map((r) => r.id).join(",");
  const [prev, setPrev] = useState(order);
  useEffect(() => {
    if (prev === order) return;
    const t = window.setTimeout(() => setPrev(order), 3000);
    return () => window.clearTimeout(t);
  }, [order, prev]);
  if (rows.length === 0) return <p className="sx-empty">{empty}</p>;
  const before = prev.split(",");
  return (
    <ol className="sx-rank" style={{ height: rows.length * ROW }} aria-label="Clasificación">
      {rows.map((r, i) => {
        const was = before.indexOf(r.id);
        const up = was >= 0 ? was - i : 0;
        return (
          <li key={r.id} className="sx-rank-row" data-me={r.me} style={{ transform: `translateY(${i * ROW}px)` }}>
            <span className="sx-rank-n" data-p={i + 1}>{i + 1}</span>
            <AvatarView card={r.avatar} size={40} label={`Avatar de @${r.avatar.username}`} />
            <span className="sx-grow sx-rank-t"><strong>{r.me ? "Vos" : `@${r.avatar.username}`}</strong><span className="sx-muted sx-xs">{r.sub ?? `Nivel ${r.avatar.level}`}</span></span>
            <span className="sx-rank-v"><strong>{r.value}</strong><span className="sx-xs sx-muted">{unit}</span></span>
            {up > 0 && <span className="sx-pill sx-pill-ok" aria-label={`Subió ${up}`}>↑{up}</span>}
          </li>
        );
      })}
    </ol>
  );
}
