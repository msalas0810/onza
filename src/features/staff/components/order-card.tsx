"use client";
import { MapPin, ScanLine, Store } from "lucide-react";
import type { Order } from "@/features/orders/types";
import { minutesSince, PREP_WARNING_MIN } from "@/features/admin/attention";
import { Button, StatusBadge } from "@/components/ui/primitives";
import { formatClock } from "@/lib/clock";
import { countdownText } from "@/features/orders/countdown";
import { LevelGlass, type GlassTone } from "@/components/ui/level-glass";
import { orderAgeLevel } from "@/features/staff/order-level";
import { placePhrase } from "@/features/delivery/types";
import { OrderMapButton } from "@/features/delivery/components/order-map-button";

export type CardAction = "accept" | "ready" | "cancel";
type Stage = "queued" | "preparing" | "ready";

const stageLabel: Record<Stage, string> = {
  queued: "Nuevo",
  preparing: "Preparando",
  ready: "Listo",
};
const pendingLabel: Record<CardAction, string> = {
  accept: "Aceptando…",
  ready: "Marcando listo…",
  cancel: "Rechazando…",
};

/** Edad de la comanda: se lee de lejos por la banda y el número, no por una etiqueta chica. */
function ageOf(stage: Stage, minutes: number, left: number) {
  if (stage === "queued")
    return left <= 0 ? "late" : left <= 60000 ? "warm" : "new";
  if (stage === "ready") return minutes >= 10 ? "warm" : "calm";
  if (minutes >= PREP_WARNING_MIN) return "late";
  return minutes >= Math.ceil(PREP_WARNING_MIN / 2) ? "warm" : "calm";
}

/**
 * Medidor de la piel Vaso: mismo reloj y mismos umbrales que la banda de edad, solo cambia cómo se ve.
 * Con la piel Comanda el componente existe pero no se pinta (la banda lateral sigue mandando).
 */
function glassOf(
  stage: Stage,
  o: Order,
  now: number,
  minutes: number,
  left: number,
  age: string,
): { level: number; tone: GlassTone; label: string } {
  if (stage === "queued") {
    const sla = Math.max(
      0.5,
      (Date.parse(o.deadline) - Date.parse(o.created_at)) / 60000,
    );
    return {
      level: orderAgeLevel((now - Date.parse(o.created_at)) / 60000, sla),
      tone: left <= 0 ? "late" : left <= 60000 ? "warm" : "clear",
      label:
        left <= 0
          ? "Plazo para aceptar vencido"
          : `Quedan ${countdownText(left)} para aceptar`,
    };
  }
  if (stage === "ready") {
    // Listo y tranquilo = servido (78 %, verde); si espera de más, vuelve a medir el tiempo.
    const calm = age === "calm";
    return {
      level: calm ? 78 : orderAgeLevel(minutes, PREP_WARNING_MIN),
      tone: calm ? "ok" : (age as GlassTone),
      label: calm ? "Listo para retirar" : `Lista hace ${minutes} minutos`,
    };
  }
  return {
    level: orderAgeLevel(minutes, PREP_WARNING_MIN),
    tone: age as GlassTone,
    label: `Lleva ${minutes} de ${PREP_WARNING_MIN} minutos`,
  };
}

/**
 * Una comanda con su único paso siguiente a un toque: Aceptar (o Rechazar), Marcar listo o Entregar. Mientras el servidor
 * no confirma, el botón dice qué está haciendo y no se puede repetir; el estado nuevo llega desde el servidor, nunca se supone.
 */
export function OrderCard({
  order: o,
  now,
  showStage = false,
  fresh = false,
  soldOut,
  pending,
  online,
  failure,
  onAct,
  onReject,
  onDeliver,
}: {
  order: Order;
  now: number;
  /** En la vista combinada de teléfono, cada comanda dice en qué paso está. */
  showStage?: boolean;
  fresh?: boolean;
  soldOut: Set<string>;
  pending?: CardAction;
  online: boolean;
  failure?: string;
  onAct: (order: Order, action: "accept" | "ready") => void;
  onReject: (order: Order) => void;
  onDeliver: (order: Order) => void;
}) {
  const stage = o.status as Stage;
  const minutes = minutesSince(
    stage === "ready" ? (o.ready_at ?? o.created_at) : o.created_at,
    now,
  );
  const late = stage !== "ready" && minutes >= PREP_WARNING_MIN;
  const left = stage === "queued" ? Date.parse(o.deadline) - now : 0;
  const lapsed = stage === "queued" && left <= 0;
  const busy = pending !== undefined;
  const units = o.items.reduce((n, i) => n + i.quantity, 0);
  const toLocation = o.fulfillment === "location";
  const age = ageOf(stage, minutes, left);
  const glass = glassOf(stage, o, now, minutes, left, age);
  return (
    <article
      id={`order-${o.id}`}
      className={`ocard ${fresh ? "new" : ""}`}
      data-age={age}
      data-stage={stage}
      data-pending={pending}
      aria-label={`Pedido ${o.public_code}, ${stageLabel[stage].toLowerCase()}`}
      aria-busy={busy || undefined}
      tabIndex={-1}
    >
      <LevelGlass level={glass.level} tone={glass.tone} label={glass.label} />
      <div className="row between">
        <div className="ocard-id">
          {showStage && (
            <span className="stage" aria-hidden="true">
              {stageLabel[stage]}
            </span>
          )}
          <span className="num">#{o.public_code}</span>
        </div>
        {stage === "queued" ? (
          <span
            className={`wait countdown ${lapsed ? "late" : left <= 60000 ? "soon" : ""}`}
            aria-label={
              lapsed
                ? "Plazo para aceptar vencido"
                : `Quedan ${countdownText(left)} para aceptar`
            }
          >
            <b className="mins" aria-hidden="true">
              {lapsed ? "00:00" : countdownText(left)}
            </b>
            <span className="unit" aria-hidden="true">
              {lapsed ? "venció" : "para aceptar"}
            </span>
          </span>
        ) : (
          <span
            className={`wait ${late ? "late" : ""}`}
            aria-label={
              stage === "ready"
                ? `Listo hace ${minutes} minutos`
                : `Espera ${minutes} minutos`
            }
          >
            <b className="mins" aria-hidden="true">
              {minutes}
            </b>
            <span className="unit" aria-hidden="true">
              {stage === "ready" ? "min listo" : "min"}
            </span>
          </span>
        )}
      </div>
      {toLocation ? (
        <div className="where">
          <p
            className={`where-line ${o.spot_changed_at && Date.parse(o.spot_changed_at) > now - 10 * 60000 ? "moved" : ""}`}
          >
            <MapPin size={16} aria-hidden="true" />
            <span>Llevar {placePhrase(o, "a")}</span>
          </p>
          <OrderMapButton order={o} />
          {o.spot_changed_at && (
            <span className="muted t-label">
              El cliente cambió su lugar a las {formatClock(o.spot_changed_at)}
            </span>
          )}
        </div>
      ) : (
        <p className="where-line pickup">
          <Store size={16} aria-hidden="true" />
          <span>Retira en la barra</span>
        </p>
      )}
      {o.scheduled_for && (
        <p className="entered t-label">
          <strong>Programado para las </strong>
          <time dateTime={o.scheduled_for}>{formatClock(o.scheduled_for)}</time>
          {Date.parse(o.scheduled_for) > now && " · retiro anticipado"}
        </p>
      )}
      <ul
        className="items"
        aria-label={`${units} ${units === 1 ? "producto" : "productos"}`}
      >
        {o.items.map((i) => (
          <li key={i.id}>
            <span className="q">{i.quantity}×</span> {i.name_snapshot}
            {stage !== "ready" && soldOut.has(i.product_id) && (
              <StatusBadge tone="warning">Agotado</StatusBadge>
            )}
          </li>
        ))}
      </ul>
      {stage === "queued" && (
        <p className="entered t-label muted">
          Entró a las{" "}
          <time dateTime={o.queued_at ?? o.created_at}>
            {formatClock(o.queued_at ?? o.created_at)}
          </time>
          {lapsed && " · ya no se puede aceptar"}
        </p>
      )}
      {failure && (
        <p className="inline-error" role="alert">
          {failure}
        </p>
      )}
      {stage === "queued" && (
        <div className="acts">
          <Button
            variant="secondary"
            size="lg"
            disabled={!online || busy || lapsed}
            onClick={() => onReject(o)}
          >
            Rechazar
          </Button>
          <Button
            size="lg"
            variant="primary"
            loading={pending === "accept"}
            disabled={!online || busy || lapsed}
            onClick={() => onAct(o, "accept")}
          >
            {pending === "accept" ? pendingLabel.accept : "Aceptar"}
          </Button>
        </div>
      )}
      {stage === "preparing" && (
        <div className="acts one">
          <Button
            size="lg"
            loading={pending === "ready"}
            disabled={!online || busy}
            onClick={() => onAct(o, "ready")}
          >
            {pending === "ready" ? pendingLabel.ready : "Marcar listo"}
          </Button>
        </div>
      )}
      {stage === "ready" && (
        <div className="acts one">
          <Button
            variant="secondary"
            size="lg"
            disabled={!online}
            onClick={() => onDeliver(o)}
          >
            <ScanLine size={20} aria-hidden="true" />
            {toLocation
              ? `Entregar ${placePhrase({ spot_label: o.spot_label }, "en")}`
              : "Validar retiro"}
          </Button>
        </div>
      )}
      {pending === "cancel" && (
        <p className="t-label muted" role="status">
          {pendingLabel.cancel}
        </p>
      )}
    </article>
  );
}
