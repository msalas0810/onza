"use client";
import { newId } from "@/lib/new-id";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  History,
  PackageX,
  ScanLine,
  Settings2,
} from "lucide-react";
import { useLiveOrders } from "@/features/orders/use-live-orders";
import {
  sendCommand,
  CommandError,
  isSessionError,
} from "@/features/orders/client-api";
import type { Order } from "@/features/orders/types";
import { orderSchema } from "@/features/orders/schemas";
import { minutesSince, PREP_WARNING_MIN } from "@/features/admin/attention";
import { useNow } from "@/lib/use-now";
import {
  Button,
  EmptyState,
  Notice,
  StatusBadge,
  Toggle,
  buttonClass,
} from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/sheet";
import { ReconnectingBanner } from "@/components/ui/connection-banner";
import { SessionExpiredSheet } from "@/features/orders/components/session-expired-sheet";
import {
  PickupPanel,
  startCamera,
} from "@/features/pickup/components/pickup-panel";
import { LogoutButton } from "@/features/account/components/account-actions";
import { useOnline } from "@/lib/use-online";
import { useMediaQuery } from "@/lib/use-media-query";
import { formatClock } from "@/lib/clock";
import { countdownText } from "@/features/orders/countdown";
import type React from "react";
import type { Venue } from "@/features/catalog/server/queries";
import { spotText } from "@/features/delivery/types";
import { availabilityCommand, SoldOutSheet, useVenueStock } from "./sold-out";
import { OrderCard, type CardAction } from "./order-card";

/** Escritorio y tablet horizontal: tres columnas, una por paso. */
const lanes = [
  ["queued", "Nuevos"],
  ["preparing", "Preparando"],
  ["ready", "Listos"],
] as const;
/**
 * Teléfono y tablet vertical: «Por hacer» junta nuevos y en preparación en orden de llegada. Al aceptar, la comanda no se
 * mueve de lugar y su siguiente paso («Marcar listo») aparece en el mismo sitio; «Listos» queda para entregar.
 */
const phoneLanes = [
  ["todo", "Por hacer", ["queued", "preparing"]],
  ["ready", "Listos", ["ready"]],
] as const;
type Lane = (typeof lanes)[number][0] | (typeof phoneLanes)[number][0];
const byArrival = (a: Order, b: Order) =>
  a.created_at.localeCompare(b.created_at);
/** Lo que ya confirmó el servidor para una comanda, sin esperar a que llegue la consulta completa. */
const confirmedFields = (order: Order, next: Order): Order => ({
  ...order,
  status: next.status,
  version: next.version,
  preparing_at: next.preparing_at,
  ready_at: next.ready_at,
  delivered_at: next.delivered_at,
  payment_state: next.payment_state,
  cancel_reason: next.cancel_reason,
});
/** Qué pasó con una comanda que otra pantalla (o el cliente) cambió primero. */
function alreadyHandled(code: string, current: Order | null) {
  if (!current)
    return `#${code} cambió en otro dispositivo. Mostramos su estado actual.`;
  switch (current.status) {
    case "preparing":
      return `#${code} ya estaba aceptado en otra pantalla. Sigue en preparación.`;
    case "ready":
      return `#${code} ya estaba marcado listo en otra pantalla.`;
    case "delivered":
      return `#${code} ya se entregó.`;
    case "canceled":
      return `#${code} se canceló${current.cancel_reason ? `: ${current.cancel_reason}` : ""}.`;
    case "expired":
      return `#${code} venció antes de aceptarse. La reserva quedó liberada.`;
    default:
      return `#${code} cambió en otro dispositivo. Mostramos su estado actual.`;
  }
}
const FINAL = ["delivered", "canceled", "expired", "uncollected"];
const rejectReasons = [
  "Sin stock",
  "No podemos prepararlo ahora",
  "Pedido duplicado",
  "Otro motivo",
] as const;

const clockTime = formatClock;

export function StaffQueue({
  venue,
  role = "bartender",
  canSwitch = false,
  canMarkSoldOut = true,
  reasonReachesCustomer = false,
}: {
  venue: Venue;
  role?: "admin" | "bartender" | "onza";
  canSwitch?: boolean;
  /** Falso si la base de un empleado todavía no tiene la migración 057. */
  canMarkSoldOut?: boolean;
  reasonReachesCustomer?: boolean;
}) {
  const {
    orders: liveOrders,
    loading,
    error,
    connection,
    refresh,
    sessionExpired,
    access,
    clockOffset,
  } = useLiveOrders({ venueId: venue.id });
  const online = useOnline();
  const wide = useMediaQuery("(min-width: 1024px)");
  // Respuestas ya confirmadas por el servidor que la consulta en vivo todavía no trajo (solo si son más nuevas).
  const [confirmed, setConfirmed] = useState<Record<string, Order>>({});
  const orders = liveOrders.map((o) => {
    const next = confirmed[o.id];
    return next && next.version > o.version ? next : o;
  });
  const stock = useVenueStock(venue.id);
  const [soldOutSheet, setSoldOutSheet] = useState(false);
  // Al rechazar por «Sin stock»: productos del pedido que además quedan agotados.
  const [ranOut, setRanOut] = useState<Set<string>>(new Set());
  const hasNew = orders.some((o) => o.status === "queued");
  // Con pedidos nuevos el reloj avanza cada segundo para la cuenta regresiva; si no, cada 30 s.
  const deviceNow = useNow(hasNew ? 1000 : 30000);
  const now = deviceNow + clockOffset;
  const [tab, setTab] = useState<Lane>("todo");
  // La pestaña elegida en un ancho no existe en el otro: se traduce a la equivalente.
  const lane: Lane = wide
    ? tab === "todo"
      ? "queued"
      : tab
    : tab === "queued" || tab === "preparing"
      ? "todo"
      : tab;
  // Zona que atiende esta persona: «all», «bar» (retiros en barra) o el nombre de una zona de entrega.
  const [zone, setZone] = useState<string>("all");
  const [cardErrors, setCardErrors] = useState<
    Record<string, { message: string; version: number }>
  >({});
  const [notice, setNotice] = useState("");
  // Una acción en curso por comanda: las demás siguen operables mientras esta espera respuesta.
  const [pending, setPending] = useState<Record<string, CardAction>>({});
  const [paused, setPaused] = useState(venue.paused);
  const [autoAccept, setAutoAccept] = useState(venue.auto_accept ?? false);
  const [pickup, setPickup] = useState(false);
  const [settings, setSettings] = useState(false);
  const camera = useRef<Promise<MediaStream> | null>(null);
  const [resumeOrderId, setResumeOrderId] = useState<string | null>(null);
  const [pickupRevision, setPickupRevision] = useState(0);
  const [rejecting, setRejecting] = useState<Order | null>(null);
  const [reason, setReason] = useState<string>(rejectReasons[0]);
  const [detail, setDetail] = useState("");
  const [reasonError, setReasonError] = useState("");
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [sound, setSound] = useState(false);
  const [expired, setExpired] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const seen = useRef<Set<string> | null>(null);
  const keys = useRef(new Map<string, string>());
  const locks = useRef(new Set<string>());

  // Pedido nuevo: se resalta dos segundos y, con el sonido activado (tras un gesto), suena un tono corto.
  useEffect(() => {
    if (loading) return;
    const ids = new Set(orders.map((o) => o.id));
    if (seen.current === null) {
      seen.current = ids;
      return;
    }
    const known = seen.current;
    const added = orders.filter(
      (o) => o.status === "queued" && !known.has(o.id),
    );
    seen.current = ids;
    if (!added.length) return;
    const timer = setTimeout(() => {
      setFresh((current) => new Set([...current, ...added.map((o) => o.id)]));
      if (sound && audio.current?.state === "running") {
        const osc = audio.current.createOscillator();
        const gain = audio.current.createGain();
        osc.connect(gain);
        gain.connect(audio.current.destination);
        osc.frequency.value = 660;
        gain.gain.setValueAtTime(0.08, audio.current.currentTime);
        gain.gain.exponentialRampToValueAtTime(
          0.001,
          audio.current.currentTime + 0.3,
        );
        osc.start();
        osc.stop(audio.current.currentTime + 0.3);
      }
    }, 0);
    const clear = setTimeout(() => setFresh(new Set()), 2400);
    return () => {
      clearTimeout(timer);
      clearTimeout(clear);
    };
  }, [orders, loading, sound]);
  useEffect(
    () => () => {
      void audio.current?.close();
    },
    [],
  );

  // Un pedido que llega a 0:00 se reconcilia en el servidor (vence y libera la reserva) con una consulta nueva.
  const lapsedIds = orders
    .filter((o) => o.status === "queued" && Date.parse(o.deadline) - now <= 0)
    .map((o) => o.id)
    .join(",");
  useEffect(() => {
    if (lapsedIds) refresh();
  }, [lapsedIds, refresh]);
  /** «Validar retiro» abre el escáner y pide la cámara dentro del mismo toque (Safari lo exige). */
  const openPickup = (options: { resume?: string } = {}) => {
    camera.current = options.resume ? null : startCamera();
    camera.current?.catch(() => undefined);
    setResumeOrderId(options.resume ?? null);
    setPickupRevision((n) => n + 1);
    setPickup(true);
  };
  const closePickup = () => {
    camera.current
      ?.then((media) => media.getTracks().forEach((t) => t.stop()))
      .catch(() => undefined);
    camera.current = null;
    setPickup(false);
    refresh();
  };
  const setReceiving = async (receiving: boolean) => {
    try {
      await sendCommand({
        action: "venue_update",
        venueId: venue.id,
        paused: !receiving,
      });
      setPaused(!receiving);
    } catch (e) {
      if (isSessionError(e)) setExpired(true);
      else
        setNotice(
          e instanceof Error ? e.message : "No pudimos cambiar la recepción.",
        );
    }
  };
  const isAdmin = role === "admin" || role === "onza";
  const act = async (order: Order, action: CardAction, why?: string) => {
    if (locks.current.has(order.id)) return;
    locks.current.add(order.id);
    setPending((current) => ({ ...current, [order.id]: action }));
    setNotice("");
    const key = `${order.id}:${action}:${order.version}`;
    if (!keys.current.has(key)) keys.current.set(key, newId());
    try {
      const reply = orderSchema.safeParse(
        await sendCommand({
          action,
          orderId: order.id,
          expectedVersion: order.version,
          idempotencyKey: keys.current.get(key),
          reason: why,
        }),
      );
      keys.current.delete(key);
      if (reply.success)
        setConfirmed((current) => ({
          ...current,
          [order.id]: confirmedFields(order, reply.data),
        }));
      setCardErrors((current) => {
        const { [order.id]: _removed, ...rest } = current;
        void _removed;
        return rest;
      });
    } catch (e) {
      if (isSessionError(e)) setExpired(true);
      else if (e instanceof CommandError && e.code === "ORDER_EXPIRED")
        setNotice(
          `#${order.public_code} venció: pasaron los cinco minutos para aceptarlo. La reserva quedó liberada.`,
        );
      else if (
        e instanceof CommandError &&
        ["VERSION_CONFLICT", "INVALID_TRANSITION"].includes(e.code)
      ) {
        // «Ya procesado»: se consulta el estado real y se dice qué pasó, sin repetir la acción.
        let current: Order | null = null;
        try {
          current = orderSchema.parse(
            await sendCommand({ action: "get", orderId: order.id }),
          );
          const fresh = current;
          setConfirmed((all) => ({
            ...all,
            [order.id]: confirmedFields(order, fresh),
          }));
        } catch {
          current = null;
        }
        keys.current.delete(key);
        setNotice(alreadyHandled(order.public_code, current));
      } else
        setCardErrors((current) => ({
          ...current,
          [order.id]: {
            message:
              e instanceof Error
                ? e.message
                : "No pudimos completar la acción.",
            version: order.version,
          },
        }));
    } finally {
      refresh();
      locks.current.delete(order.id);
      setPending((current) => {
        const { [order.id]: _done, ...rest } = current;
        void _done;
        return rest;
      });
    }
  };
  const submitReject = async () => {
    if (!rejecting) return;
    const text =
      reason === "Otro motivo"
        ? detail.trim()
        : `${reason}${detail.trim() ? `: ${detail.trim()}` : ""}`;
    if (text.length < 3) {
      setReasonError("Escribí un motivo de al menos 3 caracteres.");
      return;
    }
    const order = rejecting;
    const mark = reason === "Sin stock" && canMarkSoldOut ? [...ranOut] : [];
    setRejecting(null);
    setDetail("");
    setReason(rejectReasons[0]);
    setRanOut(new Set());
    // Primero se agota (para que no entre otro igual) y después se rechaza. Si agotar falla, el rechazo se hace igual.
    let markError = "";
    for (const productId of mark)
      try {
        await availabilityCommand(venue.id, productId, false, isAdmin);
      } catch (e) {
        if (isSessionError(e)) return setExpired(true);
        markError = `No quedó marcado como agotado: ${e instanceof Error ? e.message : "revisá la conexión."}`;
      }
    await act(order, "cancel", text);
    if (mark.length) await stock.reload();
    if (markError) setNotice(markError);
  };
  async function toggleSound(next: boolean) {
    if (!next) return setSound(false);
    try {
      const context = audio.current ?? new AudioContext();
      audio.current = context;
      await context.resume();
      setSound(context.state === "running");
    } catch {
      setSound(false);
    }
  }

  if (sessionExpired || expired)
    return (
      <SessionExpiredSheet open area="equipo" next={`/staff/${venue.id}`} />
    );
  if (access !== "ok")
    return (
      <EmptyState
        title={
          access === "password"
            ? "Cambiá tu contraseña temporal"
            : "Ya no tenés acceso a este local"
        }
        action={
          <Link
            className={buttonClass({ variant: "secondary" })}
            href={access === "password" ? "/equipo/clave" : "/equipo/locales"}
          >
            {access === "password" ? "Cambiar contraseña" : "Ver mis locales"}
          </Link>
        }
      >
        {access === "password"
          ? "Hasta cambiarla no podés operar."
          : "Si es un error, pedile al administrador del local que te dé acceso."}
      </EmptyState>
    );

  const active = orders.filter((o) =>
    ["queued", "preparing", "ready"].includes(o.status),
  );
  // Zonas con pedidos en curso para entregar en el lugar; con una sola zona (o ninguna) el filtro no aporta.
  const zones = [
    ...new Set(
      active
        .filter((o) => o.fulfillment === "location")
        .map((o) => o.spot_area || "Sin zona"),
    ),
  ].sort((a, b) => a.localeCompare(b, "es"));
  const showZones = active.some((o) => o.fulfillment === "location");
  const inZone = (o: Order) =>
    zone === "all" ||
    (zone === "bar"
      ? o.fulfillment !== "location"
      : o.fulfillment === "location" && (o.spot_area || "Sin zona") === zone);
  const toBring = orders.filter(
    (o) => o.status === "ready" && o.fulfillment === "location",
  ).length;
  const waiting = orders.filter((o) =>
    ["queued", "preparing"].includes(o.status),
  );
  const longest = waiting.length
    ? Math.max(...waiting.map((o) => minutesSince(o.created_at, now)))
    : 0;
  const incidents = orders.filter(
    (o) =>
      (o.payment_state === "captured" || o.payment_state === "unknown") &&
      o.status !== "delivered" &&
      o.status !== "canceled",
  );
  const closed = orders.filter((o) => FINAL.includes(o.status)).slice(0, 20);
  const shownLanes = wide
    ? lanes.map(([state, label]) => [state, label, [state]] as const)
    : phoneLanes;
  // Pedidos por aceptar en lo que atiende esta persona; el primero es el que vence antes.
  const awaiting = orders
    .filter(
      (o) => o.status === "queued" && inZone(o) && Date.parse(o.deadline) > now,
    )
    .sort((a, b) => a.deadline.localeCompare(b.deadline));
  const urgent = awaiting[0];
  const closedVenue = venue.open_state === "closed";
  return (
    <>
      <ReconnectingBanner show={/Reconect/.test(connection)} />
      <div className="board-head">
        <div className="grow">
          <h1 className="t-title title-dot">Barra</h1>
          <p className="muted t-label" role="status">
            {venue.pickup_label}
            {toBring > 0 && (
              <>
                {" "}
                · <strong className="num">{toBring}</strong>{" "}
                {toBring === 1 ? "listo para llevar" : "listos para llevar"}
              </>
            )}
            {waiting.length > 0 && (
              <>
                {" "}
                · Espera más larga{" "}
                <strong className="num">{longest} min</strong>
              </>
            )}
            {!active.length && !loading && " · Sin pedidos activos"}
          </p>
        </div>
        <span
          className={`reception ${closedVenue ? "closed" : paused ? "paused" : "open"}`}
          role="status"
        >
          <span className="dot" aria-hidden="true" />
          {closedVenue
            ? "Local cerrado"
            : paused
              ? "Pausado"
              : "Recibiendo pedidos"}
        </span>
        {autoAccept && !paused && !closedVenue && (
          <span className="reception auto" role="status">
            Aceptación automática
          </span>
        )}
        <div className="board-actions">
          {canMarkSoldOut && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setSoldOutSheet(true);
                void stock.reload();
              }}
            >
              <PackageX size={18} aria-hidden="true" />
              <span className="label">Agotados</span>
              {stock.soldOut.size > 0 && (
                <span
                  className="count-pill"
                  aria-label={`${stock.soldOut.size} agotados ahora`}
                >
                  {stock.soldOut.size}
                </span>
              )}
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setSettings(true)}
          >
            <Settings2 size={18} aria-hidden="true" />
            <span className="label">Ajustes</span>
          </Button>
        </div>
        <Button
          size="lg"
          className="pickup-cta wide-only"
          disabled={!online}
          onClick={() => openPickup()}
        >
          <ScanLine size={20} aria-hidden="true" />
          Validar retiro
        </Button>
      </div>
      <div className="stack" style={{ marginBottom: 16 }}>
        {paused && !closedVenue && (
          <Notice tone="warning" title="Pedidos pausados">
            Los clientes ven el local en pausa y no pueden pedir. Seguí con la
            cola actual.
          </Notice>
        )}
        {(error || notice) && (
          <Notice tone={error ? "danger" : "warning"}>{error || notice}</Notice>
        )}
      </div>
      {showZones && (
        <div
          className="chips"
          role="group"
          aria-label="Qué atiendo"
          style={{ marginBottom: 12 }}
        >
          {[
            ["all", "Todo"],
            ["bar", "Barra"],
            ...zones.map((z) => [z, z] as const),
          ].map(([value, label]) => (
            <button
              type="button"
              className="chip"
              key={value}
              aria-current={zone === value ? "true" : undefined}
              onClick={() => setZone(value)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {/* El paso siguiente de la más vieja por aceptar, a un toque aunque la lista larga la deje fuera de vista. */}
      {!wide && lane === "todo" && urgent && (
        <button
          type="button"
          className="queue-jump"
          onClick={() => {
            const card = document.getElementById(`order-${urgent.id}`);
            card?.scrollIntoView({ block: "center" });
            card?.focus({ preventScroll: true });
          }}
        >
          <span className="dot" aria-hidden="true" />
          <span className="grow">
            {awaiting.length === 1
              ? "1 pedido por aceptar"
              : `${awaiting.length} pedidos por aceptar`}
          </span>
          <span className="num">
            {countdownText(Math.max(0, Date.parse(urgent.deadline) - now))}
          </span>
          <ArrowDown size={18} aria-hidden="true" />
        </button>
      )}
      <div
        className="board-tabs"
        role="tablist"
        aria-label="Cola de pedidos"
        style={
          {
            "--seg-count": shownLanes.length,
            "--seg-index": Math.max(
              0,
              shownLanes.findIndex(([state]) => state === lane),
            ),
          } as React.CSSProperties
        }
      >
        <span className="seg-thumb" aria-hidden="true" />
        {shownLanes.map(([state, label, statuses]) => {
          const inLane = orders.filter(
            (o) =>
              (statuses as readonly string[]).includes(o.status) && inZone(o),
          );
          // En teléfono y tablet solo se ve una columna: la pestaña avisa que en otra hay pedidos atrasados.
          const delayed = inLane.filter(
            (o) =>
              o.status === "preparing" &&
              minutesSince(o.created_at, now) >= PREP_WARNING_MIN,
          ).length;
          return (
            <button
              key={state}
              role="tab"
              aria-selected={lane === state}
              onClick={() => setTab(state)}
            >
              {label}
              <span className={delayed ? "n late" : "n"}>{inLane.length}</span>
              {delayed > 0 && (
                <span className="sr-only">
                  {delayed === 1 ? "1 atrasado" : `${delayed} atrasados`}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {loading && (
        <div
          className="stack"
          aria-busy="true"
          aria-label="Consultando la cola"
        >
          <div className="sk" style={{ height: 160 }} />
        </div>
      )}
      <div className="board" data-layout={wide ? "columns" : "combined"}>
        {shownLanes.map(([state, label, statuses]) => {
          const list = orders
            .filter(
              (o) =>
                (statuses as readonly string[]).includes(o.status) && inZone(o),
            )
            .sort(byArrival);
          return (
            <section
              key={state}
              className="col"
              hidden={lane !== state}
              aria-label={label}
            >
              <div className="col-head">
                <h2>{label}</h2>
                <span className="count-pill">{list.length}</span>
              </div>
              <div className="col col-scroll">
                {list.map((o) => (
                  <OrderCard
                    key={o.id}
                    order={o}
                    now={now}
                    showStage={!wide && state === "todo"}
                    fresh={fresh.has(o.id)}
                    soldOut={stock.soldOut}
                    pending={pending[o.id]}
                    online={online}
                    failure={
                      cardErrors[o.id]?.version === o.version
                        ? cardErrors[o.id].message
                        : undefined
                    }
                    onAct={(order, action) => void act(order, action)}
                    onReject={(order) => {
                      setReasonError("");
                      setRanOut(new Set());
                      setRejecting(order);
                    }}
                    onDeliver={() => openPickup()}
                  />
                ))}
                {!list.length && !loading && (
                  <p className="muted t-label" style={{ padding: "16px 0" }}>
                    {state === "queued"
                      ? "Sin pedidos nuevos."
                      : state === "preparing"
                        ? "Nada en preparación."
                        : state === "todo"
                          ? "Nada por preparar. Los pedidos nuevos aparecen acá."
                          : "Nada esperando retiro."}
                  </p>
                )}
              </div>
            </section>
          );
        })}
      </div>
      {incidents.length > 0 && (
        <section className="stack" style={{ marginTop: 32 }}>
          <h2>Incidencias de cobro o entrega</h2>
          {incidents.map((o) => (
            <Notice
              key={o.id}
              tone="warning"
              title={`#${o.public_code}`}
              action={
                o.claim_id ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openPickup({ resume: o.id })}
                  >
                    Retomar entrega
                  </Button>
                ) : undefined
              }
            >
              {o.payment_state === "captured"
                ? "Cobrado, entrega pendiente. Retomá el retiro sin volver a cobrar."
                : "Resultado sin confirmar. Conservá el responsable del retiro."}
            </Notice>
          ))}
        </section>
      )}
      {closed.length > 0 && (
        <details style={{ marginTop: 32 }}>
          <summary
            className="t-label"
            style={{
              cursor: "pointer",
              minHeight: 44,
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <History size={16} aria-hidden="true" />
            Cerrados hoy ({closed.length})
          </summary>
          <div className="rows" style={{ marginTop: 8 }}>
            {closed.map((o) => (
              <div className="r" key={o.id}>
                <span className="num" style={{ fontWeight: 600 }}>
                  #{o.public_code}
                </span>
                <span className="grow sub">
                  {o.items
                    .map((i) => `${i.quantity}× ${i.name_snapshot}`)
                    .join(", ")}
                  {o.fulfillment === "location" && o.spot_label && (
                    <>
                      {" · "}
                      {o.status === "delivered"
                        ? "Entregado en"
                        : "Era para"}{" "}
                      {spotText(o)}
                      {o.status === "delivered" &&
                        o.delivered_at &&
                        ` a las ${clockTime(o.delivered_at)}`}
                      {o.status === "delivered" &&
                        o.delivered_by_name &&
                        ` · ${o.delivered_by_name}`}
                    </>
                  )}
                </span>
                <StatusBadge
                  tone={o.status === "delivered" ? "success" : "danger"}
                >
                  {o.status === "delivered" ? "Entregado" : "Cerrado"}
                </StatusBadge>
              </div>
            ))}
          </div>
        </details>
      )}
      <div className="pickup-dock">
        <Button size="lg" block disabled={!online} onClick={() => openPickup()}>
          <ScanLine size={20} aria-hidden="true" />
          Validar retiro
        </Button>
      </div>
      <Sheet
        open={pickup}
        onOpenChange={(open) => (open ? setPickup(true) : closePickup())}
        title={resumeOrderId ? "Retomar entrega" : "Validar retiro"}
        description="Escaneá el QR del cliente o ingresá su código privado. El número del pedido no autoriza la entrega."
      >
        {pickup && (
          <PickupPanel
            key={pickupRevision}
            venueId={venue.id}
            camera={camera.current}
            resumeOrderId={resumeOrderId}
            onChanged={refresh}
            onDone={closePickup}
          />
        )}
      </Sheet>
      <SoldOutSheet
        open={soldOutSheet}
        onOpenChange={setSoldOutSheet}
        venueId={venue.id}
        admin={isAdmin}
        stock={stock}
        disabled={!online}
        onSessionExpired={() => setExpired(true)}
      />
      <Sheet
        open={settings}
        onOpenChange={setSettings}
        title="Ajustes de la barra"
      >
        <div className="stack">
          {closedVenue ? (
            <Notice tone="warning">
              El administrador cerró el local. La cola existente se puede seguir
              operando.
            </Notice>
          ) : (
            <Toggle
              label="Recibir pedidos nuevos"
              checked={!paused}
              disabled={!online}
              onChange={(receiving) => void setReceiving(receiving)}
            />
          )}
          <p className="hint">
            La pausa detiene pedidos nuevos y conserva los que ya están en la
            cola.
          </p>
          <Toggle
            label="Aceptación automática"
            checked={autoAccept}
            disabled={!online || (!autoAccept && !isAdmin)}
            onChange={async (enabled) => {
              try {
                await sendCommand({
                  action: "venue_auto_accept",
                  venueId: venue.id,
                  enabled,
                });
                setAutoAccept(enabled);
              } catch (e) {
                if (isSessionError(e)) setExpired(true);
                else
                  setNotice(
                    e instanceof Error
                      ? e.message
                      : "No pudimos cambiar la aceptación automática.",
                  );
              }
            }}
          />
          <p className="hint">
            {autoAccept
              ? "Acepta pedidos elegibles en el servidor, aunque la barra esté cerrada. Apagala para volver a manual."
              : isAdmin
                ? "Apagada. Configurá el máximo en preparación en Administración → Disponibilidad."
                : "Apagada. Solo administración puede activarla."}
          </p>
          <Toggle
            label="Sonido de pedidos nuevos"
            checked={sound}
            onChange={(next) => void toggleSound(next)}
          />
          {isAdmin && (
            <Link
              className={buttonClass({ variant: "secondary", block: true })}
              href={`/admin/${venue.id}?tab=ahora`}
            >
              {closedVenue ? "Abrir el local" : "Cerrar el local"} en
              Administración
            </Link>
          )}
          {canSwitch && (
            <Link
              className={buttonClass({ variant: "secondary", block: true })}
              href="/equipo/locales"
            >
              Cambiar de local
            </Link>
          )}
          <LogoutButton to="/equipo/acceso" label="Salir de este dispositivo" />
          <LogoutButton
            to="/equipo/acceso"
            everywhere
            label="Salir en todos mis dispositivos"
          />
        </div>
      </Sheet>
      <Sheet
        open={!!rejecting}
        onOpenChange={(open) => !open && setRejecting(null)}
        title={
          rejecting ? `Rechazar #${rejecting.public_code}` : "Rechazar pedido"
        }
        description={
          reasonReachesCustomer
            ? "El cliente ve el motivo."
            : "El motivo queda registrado. Avisale al cliente en la barra."
        }
        actions={
          <>
            <Button variant="secondary" onClick={() => setRejecting(null)}>
              Volver
            </Button>
            <Button variant="danger" onClick={() => void submitReject()}>
              Rechazar pedido
            </Button>
          </>
        }
      >
        <fieldset
          className="stack tight"
          style={{ border: 0, padding: 0, margin: 0 }}
        >
          <legend
            className="t-label"
            style={{ marginBottom: 8, fontWeight: 500 }}
          >
            Motivo
          </legend>
          {rejectReasons.map((r) => (
            <label className="toggle" key={r}>
              <input
                type="radio"
                name="reject-reason"
                value={r}
                checked={reason === r}
                onChange={() => setReason(r)}
                style={{ width: 20, height: 20 }}
              />
              <span className="grow">{r}</span>
            </label>
          ))}
        </fieldset>
        {reason === "Sin stock" && canMarkSoldOut && rejecting && (
          <fieldset
            className="stack tight"
            style={{ border: 0, padding: 0, margin: "16px 0 0" }}
          >
            <legend
              className="t-label"
              style={{ marginBottom: 8, fontWeight: 500 }}
            >
              ¿Qué se acabó? (queda agotado en el menú)
            </legend>
            {rejecting.items.map((i) => (
              <label className="toggle" key={i.id}>
                <input
                  type="checkbox"
                  checked={
                    ranOut.has(i.product_id) || stock.soldOut.has(i.product_id)
                  }
                  disabled={stock.soldOut.has(i.product_id)}
                  onChange={(e) =>
                    setRanOut((current) => {
                      const next = new Set(current);
                      if (e.target.checked) next.add(i.product_id);
                      else next.delete(i.product_id);
                      return next;
                    })
                  }
                  style={{ width: 20, height: 20 }}
                />
                <span className="grow">{i.name_snapshot}</span>
              </label>
            ))}
          </fieldset>
        )}
        <label className="field" style={{ marginTop: 16 }}>
          <span>
            {reason === "Otro motivo" ? "Detalle" : "Detalle (opcional)"}
          </span>
          <textarea
            value={detail}
            aria-invalid={!!reasonError}
            onChange={(e) => {
              setDetail(e.target.value);
              setReasonError("");
            }}
          />
          {reasonError && (
            <span role="alert" className="field-error">
              {reasonError}
            </span>
          )}
        </label>
      </Sheet>
    </>
  );
}
