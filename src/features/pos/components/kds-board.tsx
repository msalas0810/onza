"use client";
import { useCallback, useEffect, useState } from "react";
import { Button, Notice, StatusBadge } from "@/components/ui/primitives";
import { posCommand } from "../client";
import type { KdsBoard as Board, KdsStatus } from "../types";
import styles from "./pos.module.css";

const NEXT: Record<KdsStatus, { to: KdsStatus; label: string } | null> = {
  new: { to: "preparing", label: "Preparar" },
  preparing: { to: "ready", label: "Lista" },
  ready: { to: "served", label: "Entregada" },
  served: null,
};
const STATUS_LABEL: Record<KdsStatus, string> = { new: "Nueva", preparing: "En preparación", ready: "Lista", served: "Entregada" };
const TONE: Record<KdsStatus, "neutral" | "warning" | "success" | "brand"> = { new: "brand", preparing: "warning", ready: "success", served: "neutral" };
const KIND = { quick: "Mostrador", tab: "Cuenta", table: "Mesa" } as const;

/** Minutos desde el envío, con el reloj del servidor como referencia para no depender de la hora del dispositivo. */
function minutesSince(iso: string, nowMs: number) {
  return Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 60000));
}

/**
 * Pantalla de cocina o barra. Muestra lo enviado desde la caja, de lo más antiguo a lo más nuevo, y deja avanzar cada línea.
 * Se actualiza cada 5 s con la pestaña visible. Si la red falla, el aviso queda en pantalla hasta que vuelve a leer.
 */
export function KdsBoard({ initial }: { initial: Board }) {
  const [board, setBoard] = useState(initial);
  const [station, setStation] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // Desfase entre el reloj del servidor y el del dispositivo, medido en cada lectura.
  const [skew, setSkew] = useState(0);
  const [tick, setTick] = useState(() => new Date(initial.now).getTime());

  const refresh = useCallback(async (st: string) => {
    const r = await posCommand<Board>({ command: "kds_board", venueId: initial.venueId, ...(st ? { station: st } : {}) });
    if (r.ok) {
      setBoard(r.result);
      setSkew(new Date(r.result.now).getTime() - Date.now());
      setTick(new Date(r.result.now).getTime());
      setError(null);
    } else setError(r.message);
  }, [initial.venueId]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setTick(Date.now() + skew);
      if (document.visibilityState === "visible") void refresh(station);
    }, 5000);
    return () => window.clearInterval(id);
  }, [refresh, station, skew]);

  async function bump(lineIds: string[], status: KdsStatus) {
    setBusy(lineIds.join(","));
    const r = await posCommand({ command: "kds_bump", lineIds, status });
    setBusy(null);
    if (!r.ok) setError(r.message);
    await refresh(station);
  }

  return (
    <div className={styles.kds}>
      <div className={styles.kdsBar}>
        <h1>Comandas</h1>
        <nav className="chips" aria-label="Estación">
          <button type="button" className="chip" aria-pressed={station === ""} onClick={() => { setStation(""); void refresh(""); }}>Todas</button>
          {board.stations.map((s) => (
            <button key={s} type="button" className="chip" aria-pressed={station === s} onClick={() => { setStation(s); void refresh(s); }}>{s}</button>
          ))}
        </nav>
      </div>
      {error && <Notice tone="danger" title="Sin conexión con la caja" action={<Button size="sm" variant="secondary" onClick={() => refresh(station)}>Reintentar</Button>}>{error}</Notice>}
      {board.tickets.length === 0 ? (
        <p className="muted">No hay comandas pendientes{station ? ` en ${station}` : ""}.</p>
      ) : (
        <ol className={styles.kdsGrid} aria-label="Comandas pendientes">
          {board.tickets.map((t) => {
            const age = minutesSince(t.firstSentAt, tick);
            const pending = t.lines.filter((l) => l.status !== "ready");
            return (
              <li key={t.checkId} className={styles.ticket} data-age={age >= 20 ? "late" : age >= 10 ? "warn" : "ok"}>
                <header className={styles.ticketHead}>
                  <strong>#{t.number} · {t.table ?? t.name ?? KIND[t.kind]}</strong>
                  <span aria-label={`Hace ${age} minutos`}>{age} min</span>
                </header>
                <ul className={styles.ticketLines}>
                  {t.lines.map((l) => {
                    const next = NEXT[l.status];
                    return (
                      <li key={l.id}>
                        <div>
                          <strong>{l.quantity}× {l.name}</strong>
                          {l.modifiers.length > 0 && <span className="muted t-label"> {l.modifiers.map((m) => m.name).join(", ")}</span>}
                          {l.note && <p className={styles.ticketNote}>{l.note}</p>}
                          <div className={styles.ticketMeta}><StatusBadge plain tone={TONE[l.status]}>{STATUS_LABEL[l.status]}</StatusBadge>{!station && <span className="muted t-label">{l.station}</span>}{l.seat ? <span className="muted t-label">asiento {l.seat}</span> : null}</div>
                        </div>
                        {next && <Button size="sm" variant={next.to === "ready" ? "primary" : "secondary"} loading={busy === l.id} onClick={() => bump([l.id], next.to)}>{next.label}</Button>}
                      </li>
                    );
                  })}
                </ul>
                {pending.length > 1 && <Button block variant="secondary" loading={busy === pending.map((l) => l.id).join(",")} onClick={() => bump(pending.map((l) => l.id), "ready")}>Todo listo</Button>}
                {pending.length === 0 && <Button block onClick={() => bump(t.lines.map((l) => l.id), "served")}>Entregar todo</Button>}
              </li>
            );
          })}
        </ol>
      )}
      {board.recent.length > 0 && (
        <details className={styles.box}>
          <summary>Entregadas hace poco ({board.recent.length})</summary>
          <ul className={styles.ticketLines}>
            {board.recent.map((r) => (
              <li key={r.id}>
                <span>#{r.checkNumber} · {r.quantity}× {r.name} <span className="muted">· {r.station}</span></span>
                <Button size="sm" variant="quiet" onClick={() => bump([r.id], "ready")}>Recuperar</Button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
