"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/primitives";
import { formatClock } from "@/lib/format";
import { posCommand } from "../client";

type Open = { id: string; clockIn: string } | null;

/** Marca de asistencia de quien tiene la sesión. Cada persona marca solo por sí misma; gerencia corrige desde el panel. */
export function ClockButton({ venueId }: { venueId: string }) {
  const [open, setOpen] = useState<Open | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void posCommand<{ open: Open }>({ command: "clock_status", venueId }).then((r) => { if (alive && r.ok) setOpen(r.result.open); });
    return () => { alive = false; };
  }, [venueId]);
  if (open === undefined) return null;
  return (
    <div className="stack" aria-live="polite">
      <p className="t-label muted">{open ? `Entrada marcada a las ${formatClock(open.clockIn)}` : "Sin entrada marcada"}</p>
      <Button size="sm" variant="secondary" loading={busy} onClick={async () => {
        setBusy(true);
        setError(null);
        const r = await posCommand<{ id: string; clockIn: string; clockOut: string | null }>({ command: "clock", venueId, action: open ? "out" : "in" });
        setBusy(false);
        if (!r.ok) return setError(r.message);
        setOpen(r.result.clockOut ? null : { id: r.result.id, clockIn: r.result.clockIn });
      }}>{open ? "Marcar salida" : "Marcar entrada"}</Button>
      {error && <p className="t-label" role="alert">{error}</p>}
    </div>
  );
}
