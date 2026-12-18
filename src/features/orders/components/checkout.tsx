"use client";
import { formatNumber } from "@/lib/format";
import { newId } from "@/lib/new-id";
import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, Lock, MapPin } from "lucide-react";
import { browserDb } from "@/lib/supabase/browser";
import { z } from "zod";
import { errorMessage, type FailureDetail } from "@/lib/errors";
import {
  useCart,
  cartTotal,
  writeCart,
  readCart,
  setProductQuantity,
} from "../cart-store";
import {
  Button,
  Price,
  EmptyState,
  Notice,
  SegmentedControl,
  buttonClass,
} from "@/components/ui/primitives";
import { sendCommand, CommandError, isSessionError } from "../client-api";
import { statusLabels, type Order } from "../types";
import { orderSchema } from "../schemas";
import { SessionExpiredSheet } from "./session-expired-sheet";
import { JoinRewards } from "@/features/account/components/join-rewards";
import {
  WaitlistPanel,
  waitlistRequest,
  type WaitlistEntry,
} from "./waitlist-panel";
import { formatClock } from "@/lib/clock";
import { useOnline } from "@/lib/use-online";
import {
  describeChoice,
  LocationPicker,
} from "@/features/delivery/components/location-picker";
import {
  deliveryFrom,
  readLocationPreference,
  writeLocationPreference,
  type LocationPref,
} from "@/features/delivery/spot-preference";
import { offersBar, offersLocation, spotText, yourSpot, type DeliveryOptions } from "@/features/delivery/types";
import { deliveryOptionsSchema } from "@/features/delivery/schemas";

/** Rechazos en los que el servidor no creó nada: el intento se puede descartar sin riesgo de duplicar. */
const DEFINITIVE = [
  "OUT_OF_STOCK",
  "PRICE_CHANGED",
  "VENUE_CLOSED",
  "VENUE_PAUSED",
  "VENUE_CAPACITY",
  "INVALID_QUANTITY",
  "INVALID_INPUT",
  "POLICY_REQUIRED",
  "RESOURCE_NOT_FOUND",
  "RATE_LIMITED",
  "STAFF_CANNOT_ORDER",
  "ONBOARDING_REQUIRED",
  "CANCEL_COOLDOWN",
  "SPOT_REQUIRED",
  "SPOT_INVALID",
  "MAP_OUTDATED",
  "OUTSIDE_AREA",
  "DELIVERY_UNAVAILABLE",
];
const ACTIVE = ["pending_authorization", "queued", "preparing", "ready"];
const legacyAttemptKey = "onza-checkout-attempt";
/** El intento pendiente es de la cuenta, igual que el carrito: otra cuenta en el mismo equipo nunca lo hereda. */
export const checkoutAttemptKey = (userId: string | null) =>
  userId ? `${legacyAttemptKey}:${userId}` : legacyAttemptKey;
const attemptSchema = z.object({ fingerprint: z.string(), key: z.string() });
function readAttempt(key: string) {
  try {
    const parsed = attemptSchema.safeParse(
      JSON.parse(localStorage.getItem(key) ?? "null"),
    );
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
const attemptStatusSchema = z.discriminatedUnion("attempt", [
  z.object({ attempt: z.literal("none") }),
  z.object({ attempt: z.literal("found"), order: orderSchema }),
]);

/**
 * `accounts`: modo con cuentas (ACCOUNTS_REQUIRED). `member`: cuenta registrada de cliente (puntos, lista de espera).
 * `profiled`: tiene perfil, donde ya aceptó mayoría de edad y condiciones. El invitado compra igual, sin interrupciones.
 */
export function Checkout({
  accounts = false,
  member = false,
  profiled = false,
  demo = true,
}: {
  accounts?: boolean;
  member?: boolean;
  profiled?: boolean;
  /** Pagos de demostración (siempre, mientras no haya proveedor real): se dice en la confirmación. */
  demo?: boolean;
}) {
  const cart = useCart();
  const router = useRouter();
  const online = useOnline();
  // Con perfil, la mayoría de edad y las condiciones ya se aceptaron (con fecha y versión). Si no, se confirman acá.
  const [adult, setAdult] = useState(profiled);
  const [policy, setPolicy] = useState(profiled);
  const [error, setError] = useState<{
    code: string;
    message: string;
    detail?: FailureDetail;
  } | null>(null);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [waiting, setWaiting] = useState<WaitlistEntry | null>(null);
  const [joining, setJoining] = useState(false);
  const venueId = cart?.venueId;
  // Recuperar el lugar en la lista de espera al volver a esta pantalla (vive en el servidor).
  useEffect(() => {
    if (!member || !venueId) return;
    let closed = false;
    void waitlistRequest("status", venueId)
      .then((entry) => {
        if (
          !closed &&
          (entry.status === "waiting" || entry.status === "offered")
        )
          setWaiting(entry);
      })
      .catch(() => undefined);
    return () => {
      closed = true;
    };
  }, [member, venueId]);
  // Canje de puntos del local (solo cuentas personales): saldo, tope del local y cuántos usar en este pedido.
  const subtotal = cart ? cartTotal(cart) : 0;
  const [rewards, setRewards] = useState<{ enabled: boolean; balance: number; max_points: number; max_percent: number } | null>(null);
  const [points, setPoints] = useState(0);
  useEffect(() => {
    if (!member || !venueId || subtotal <= 0) return;
    const controller = new AbortController();
    void fetch(`/api/rewards?venue=${venueId}&total=${subtotal}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => (response.ok ? ((await response.json()) as { result?: typeof rewards }).result ?? null : null))
      .then((next) => {
        setRewards(next && next.enabled ? next : null);
        setPoints((current) => Math.min(current, next?.max_points ?? 0));
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [member, venueId, subtotal]);
  // Pedido anticipado: el local fija la anticipación mínima y la ventana máxima; el servidor valida la hora.
  const [preorder, setPreorder] = useState<{ lead: number; hours: number } | null>(null);
  const [later, setLater] = useState(false);
  const [when, setWhen] = useState("");
  useEffect(() => {
    if (!venueId) return;
    let closed = false;
    // El pedido anticipado es opcional: si el cliente de datos no está configurado o la consulta falla, simplemente no se ofrece.
    // Un `throw` síncrono aquí tumbaría toda la pantalla de pago.
    let query;
    try {
      query = browserDb()
        .from("venues")
        .select("preorder_enabled,preorder_lead_minutes,preorder_max_hours")
        .eq("id", venueId)
        .maybeSingle();
    } catch {
      return;
    }
    void Promise.resolve(query)
      .then(({ data }) => {
        if (closed) return;
        setPreorder(data?.preorder_enabled ? { lead: data.preorder_lead_minutes, hours: data.preorder_max_hours } : null);
      })
      .catch(() => undefined);
    return () => {
      closed = true;
    };
  }, [venueId]);
  const [mountedAt] = useState(() => Date.now());
  const localInput = (offsetMinutes: number) => {
    const d = new Date(mountedAt + offsetMinutes * 60_000);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  };
  const scheduledFor = preorder && later && when ? new Date(when).toISOString() : null;
  const joinWaitlist = async () => {
    if (!venueId) return;
    setJoining(true);
    try {
      setWaiting(await waitlistRequest("join", venueId));
      setError(null);
    } catch (e) {
      const failure = e as Error & { code?: string; retryAt?: string };
      setError({
        code: failure.code ?? "UNKNOWN",
        message: failure.message,
        detail: failure.retryAt ? { retryAt: failure.retryAt } : undefined,
      });
    } finally {
      setJoining(false);
    }
  };
  // Cómo entrega este local y dónde quiere recibirlo el cliente. Los lugares los valida el servidor al pedir.
  const [options, setOptions] = useState<DeliveryOptions | null>(null);
  const [optionsError, setOptionsError] = useState(false);
  const [reloadOptions, setReloadOptions] = useState(0);
  const [way, setWay] = useState<"bar" | "location">("bar");
  // Dónde quiere recibirlo: un toque en el mapa (con la mesa del QR como pista) o un lugar de la lista.
  const [pref, setPref] = useState<LocationPref | null>(null);
  const wayTouched = useRef(false);
  const choice = options
    ? describeChoice(pref, options.spots, options.map ?? null)
    : null;
  useEffect(() => {
    if (!venueId) return;
    let closed = false;
    void fetch(`/api/delivery?venue=${venueId}`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("delivery");
        return deliveryOptionsSchema.parse(await response.json());
      })
      .then((next) => {
        if (closed) return;
        const saved = readLocationPreference(venueId);
        // Un lugar o un mapa que el local ya cambió no se conserva: se vuelve a marcar.
        const known = (p: LocationPref | null) =>
          describeChoice(p, next.spots, next.map ?? null) !== null;
        setOptions(next);
        setOptionsError(false);
        setPref((current) =>
          known(current) ? current : known(saved) ? saved : null,
        );
        setWay((current) =>
          next.mode === "location"
            ? "location"
            : next.mode === "bar"
              ? "bar"
              : wayTouched.current
                ? current
                : known(saved)
                  ? "location"
                  : "bar",
        );
      })
      .catch(() => {
        if (!closed) setOptionsError(true);
      });
    return () => {
      closed = true;
    };
  }, [venueId, reloadOptions]);
  const allowAnother = useRef(false);
  const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(false);
  const [placed, setPlaced] = useState<Order | null>(null);
  const lock = useRef(false);
  if (placed)
    return (
      <div
        className="state"
        role="status"
        aria-live="polite"
        style={{ paddingTop: 64 }}
      >
        <div className="vaso">
          <span className="outline" />
          <span className="fill" />
        </div>
        <h1 className="t-title">Pedido enviado</h1>
        <p>
          #{placed.public_code} · {placed.venue.name}
          <br />
          {placed.spot_label
            ? `Te lo llevamos a ${spotText(placed)}. Te avisamos cuando esté listo.`
            : "Te avisamos cuando esté listo."}
        </p>
        {(placed.redeemed_minor ?? 0) > 0 && <p className="muted">Usaste puntos por <Price amount={placed.redeemed_minor ?? 0} />. Pagás <Price amount={Math.max(placed.total_minor - (placed.redeemed_minor ?? 0), 0)} />.</p>}
        {placed.redeem_error && <p className="muted">No pudimos aplicar tus puntos: {errorMessage(new Error(placed.redeem_error))} Tu pedido quedó a precio completo.</p>}
        {accounts && !member && <JoinRewards next={`/orders/${placed.id}`} />}
        <Link
          className={buttonClass({ variant: "secondary" })}
          href={`/orders/${placed.id}`}
        >
          Ver pedido
        </Link>
      </div>
    );
  if (!cart?.items.length)
    return (
      <EmptyState
        title="Tu carrito está vacío"
        action={
          <Link className={buttonClass()} href="/">
            Explorar locales
          </Link>
        }
      >
        Elegí un local y armá tu ronda.
      </EmptyState>
    );
  const submit = async () => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    setActiveOrder(null);
    let attemptKey = legacyAttemptKey;
    try {
      if (options && offersLocation(options.mode) && way === "location" && !choice) {
        setError({
          code: "SPOT_REQUIRED",
          message: options.map
            ? "Tocá el mapa donde estás para que te lleven el pedido."
            : `Elegí ${yourSpot(options.noun)} para que te lleven el pedido.`,
        });
        return;
      }
      const db = browserDb();
      const {
        data: { user },
      } = await db.auth.getUser();
      if (accounts) {
        // Sin sesión se compra como invitado, sin pedir registro (045). Una cuenta del equipo la rechaza el servidor.
        if (!user) {
          const { error } = await db.auth.signInAnonymously();
          if (error)
            throw new Error("No pudimos abrir tu pedido como invitado. Volvé a intentarlo en unos minutos.");
        }
      } else if (!user) {
        const { error } = await db.auth.signInAnonymously();
        if (error)
          throw new Error(
            "No pudimos iniciar tu sesión invitada. Volvé a intentarlo en unos minutos.",
          );
      }
      // Una cuenta del equipo no compra: lo decide el servidor (STAFF_CANNOT_ORDER) y la pantalla explica por qué.
      const current = await db.auth.getUser();
      attemptKey = checkoutAttemptKey(current.data.user?.id ?? null);
      const input = {
        action: "create",
        venueId: cart.venueId,
        items: cart.items.map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
          expectedProductVersion: i.version,
          expectedPriceMinor: i.priceMinor,
        })),
        termsVersion: "demo-v1",
        privacyVersion: "demo-v1",
        adult,
        ...(points > 0 ? { redeemPoints: points } : {}),
        ...(scheduledFor ? { scheduledFor } : {}),
        // Un local solo de barra no envía nada nuevo: el pedido es idéntico al de siempre.
        ...(options && offersLocation(options.mode)
          ? {
              delivery:
                (way === "location" && choice && pref
                  ? deliveryFrom(pref)
                  : null) ?? { mode: "bar" },
            }
          : {}),
      };
      const fingerprint = JSON.stringify(input);
      const previous = readAttempt(attemptKey) ?? readAttempt(legacyAttemptKey);
      localStorage.removeItem(legacyAttemptKey);
      let attempt = previous;
      // Un intento anterior con otro carrito no bloquea a ciegas: el servidor dice si creó un pedido (y espera a que
      // termine un envío en curso con esa clave). Sin pedido, se descarta; con un pedido activo, se muestra cuál es.
      if (previous && previous.fingerprint !== fingerprint) {
        const status = attemptStatusSchema.parse(
          await sendCommand({
            action: "attempt_status",
            idempotencyKey: previous.key,
          }),
        );
        attempt = null;
        localStorage.removeItem(attemptKey);
        if (
          status.attempt === "found" &&
          ACTIVE.includes(status.order.status) &&
          !allowAnother.current
        ) {
          setActiveOrder(status.order);
          return;
        }
      }
      allowAnother.current = false;
      attempt ??= { fingerprint, key: newId() };
      localStorage.setItem(attemptKey, JSON.stringify(attempt));
      const order = orderSchema.parse(
        await sendCommand({ ...input, idempotencyKey: attempt.key }),
      );
      setWaiting(null);
      if (JSON.stringify(readCart()) === JSON.stringify(cart)) writeCart(null);
      localStorage.removeItem(attemptKey);
      setPlaced(order);
      setTimeout(() => router.push(`/orders/${order.id}`), 1800);
    } catch (e) {
      if (isSessionError(e)) {
        setExpired(true);
        return;
      }
      // Un rechazo definitivo del servidor revierte toda la transacción: no hay pedido que proteger con la misma clave.
      if (e instanceof CommandError && DEFINITIVE.includes(e.code))
        localStorage.removeItem(attemptKey);
      // El local cambió sus lugares mientras tanto: se vuelve a leer la lista y se elige de nuevo.
      if (
        e instanceof CommandError &&
        [
          "SPOT_INVALID",
          "SPOT_REQUIRED",
          "DELIVERY_UNAVAILABLE",
          "MAP_OUTDATED",
        ].includes(e.code)
      ) {
        setPref(null);
        if (venueId) writeLocationPreference(venueId, null);
        setReloadOptions((n) => n + 1);
      }
      setError({
        code: e instanceof CommandError ? e.code : "UNKNOWN",
        detail: e instanceof CommandError ? e.detail : undefined,
        message:
          e instanceof CommandError
            ? e.message
            : e instanceof Error &&
                e.message.includes("SUPABASE_NOT_CONFIGURED")
              ? errorMessage(e)
              : e instanceof Error
                ? e.message
                : errorMessage(e),
      });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const total = cartTotal(cart);
  const affected = error?.detail?.productId
    ? cart.items.find((i) => i.productId === error.detail?.productId)
    : undefined;
  const lineIssue =
    error && ["OUT_OF_STOCK", "PRICE_CHANGED"].includes(error.code);
  const retryable =
    error &&
    !lineIssue &&
    !DEFINITIVE.includes(error.code) &&
    error.code !== "OFFLINE";
  const fixLine = () => {
    if (!affected || !error) return;
    if (error.code === "OUT_OF_STOCK")
      setProductQuantity(affected.productId, 0);
    else if (error.detail?.priceMinor !== undefined)
      writeCart({
        ...cart,
        items: cart.items.map((i) =>
          i.productId === affected.productId
            ? {
                ...i,
                priceMinor: error.detail?.priceMinor ?? i.priceMinor,
                version: error.detail?.version ?? i.version,
              }
            : i,
        ),
      });
    setError(null);
  };
  return (
    <>
      <Link className="back" href="/cart">
        <ChevronLeft size={16} aria-hidden="true" />
        Carrito
      </Link>
      <div className="page-head">
        <h1 className="t-title">Confirmar pedido</h1>
        {/* Con entrega en el lugar, el mapa de abajo ya dice dónde: acá solo el local, y el lugar elegido va junto a «Pedir». */}
        <p className="muted">
          {cart.venueName}
          {!(options && offersLocation(options.mode) && way === "location") &&
            `, retiro en ${options?.pickupLabel ?? cart.pickupLabel}`}
        </p>
      </div>
      <div className="stack">
        {optionsError && (
          <Notice
            tone="warning"
            title="No pudimos cargar cómo entrega este local"
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setReloadOptions((n) => n + 1)}
              >
                Reintentar
              </Button>
            }
          >
            Necesitamos saberlo para enviar tu pedido a la barra o a tu lugar.
          </Notice>
        )}
        {options && offersLocation(options.mode) && (
          <section
            className="delivery-choice"
            aria-labelledby="delivery-title"
          >
            <h2 id="delivery-title" className="t-heading">
              ¿Cómo recibís tu pedido?
            </h2>
            {offersBar(options.mode) && (
              <SegmentedControl<"bar" | "location">
                block
                label="Cómo recibís tu pedido"
                value={way}
                options={[
                  { value: "bar", label: "Retirar en la barra" },
                  {
                    value: "location",
                    label: `Llevarlo a mi ${options.noun.toLowerCase()}`,
                  },
                ]}
                onChange={(next) => {
                  wayTouched.current = true;
                  setWay(next);
                }}
              />
            )}
            {way === "location" ? (
              <>
                <p className="muted t-label">
                  {options.map
                    ? "Tocá el mapa donde estás. Otro toque lo mueve."
                    : `Elegí ${yourSpot(options.noun)}.`}
                </p>
                <LocationPicker
                  noun={options.noun}
                  map={options.map ?? null}
                  spots={options.spots}
                  value={pref}
                  name="checkout-spot"
                  onChange={(next) => {
                    setPref(next);
                    if (venueId) writeLocationPreference(venueId, next);
                  }}
                />
              </>
            ) : (
              <p className="muted t-label">
                Retiralo en {options.pickupLabel} con el QR o el código privado
                de tu pedido.
              </p>
            )}
          </section>
        )}
        <div className="row between lines-head">
          <h2 className="eyebrow section-label">Tu ronda</h2>
          <Link className="link-button" href="/cart">
            Editar
          </Link>
        </div>
        <div className="lines">
          {cart.items.map((i) => (
            <div
              className={`line ${affected?.productId === i.productId ? "issue" : ""}`}
              key={i.productId}
            >
              <span className="q">{i.quantity}×</span>
              <span>{i.name}</span>
              <span className="amt">
                <Price amount={i.priceMinor * i.quantity} />
              </span>
            </div>
          ))}
        </div>
        {preorder && (
          <div className="stack tight">
            <label className="checkbox">
              <input type="checkbox" checked={later} onChange={(e) => setLater(e.target.checked)} />
              <span>Programar para más tarde</span>
            </label>
            {later && (
              <label className="field">
                <span>Hora de retiro (con al menos {preorder.lead} min de anticipación y hasta {preorder.hours} h)</span>
                <input
                  type="datetime-local"
                  value={when}
                  min={localInput(preorder.lead)}
                  max={localInput(preorder.hours * 60)}
                  onChange={(e) => setWhen(e.target.value)}
                  required
                />
              </label>
            )}
          </div>
        )}
        {rewards && rewards.max_points > 0 && (
          <div className="stack tight" aria-label="Usar mis puntos">
            <label className="field">
              <span>Usar mis puntos: tenés {formatNumber(rewards.balance)}, hasta {formatNumber(rewards.max_points)} en este pedido (cada punto vale ₡1)</span>
              <input
                type="range"
                min={0}
                max={rewards.max_points}
                step={1}
                value={points}
                onChange={(e) => setPoints(Number(e.target.value))}
                aria-valuetext={`${points} puntos`}
              />
            </label>
            {points > 0 && (
              <div className="total-row">
                <span>Puntos usados ({formatNumber(points)})</span>
                <span>−<Price amount={points * 100} /></span>
              </div>
            )}
          </div>
        )}
        <div className="total-row">
          <span>{points > 0 ? "Pagás" : "Total"}</span>
          <Price amount={Math.max(total - points * 100, 0)} />
        </div>
        {/* Onza no cobra en línea: una sola indicación compacta, acá en la confirmación. */}
        <p className="no-charge">
          <Lock size={16} aria-hidden="true" />
          {demo
            ? "Demostración: Onza no cobra nada. Pagás en el local con tus medios; no pedimos tarjeta."
            : "Pagás en el local. No pedimos tarjeta."}
        </p>
        {!profiled && (
          <>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={adult}
                onChange={(e) => setAdult(e.target.checked)}
              />
              <span>
                Confirmo que soy mayor de edad. El local puede verificarlo al
                retirar.
              </span>
            </label>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={policy}
                onChange={(e) => setPolicy(e.target.checked)}
              />
              <span>
                Acepto los{" "}
                <Link href="/policies">
                  términos y la política de privacidad
                </Link>
                .
              </span>
            </label>
          </>
        )}
        <p className="muted t-label">
          Podés cancelar hasta que el local acepte tu pedido.
        </p>
        {accounts && !member && (
          <p className="muted t-label">
            <Link href="/acceso?modo=crear&next=%2Fcheckout">Creá tu cuenta</Link> y acumulá puntos con tus compras. Es opcional.
          </p>
        )}
        {activeOrder && (
          <Notice
            tone="warning"
            title="Ya tenés un pedido activo"
            action={
              <div className="row wrap">
                <Link
                  className={buttonClass({ variant: "secondary", size: "sm" })}
                  href={`/orders/${activeOrder.id}`}
                >
                  Ver pedido activo
                </Link>
                <Button
                  variant="quiet"
                  size="sm"
                  onClick={() => {
                    allowAnother.current = true;
                    void submit();
                  }}
                >
                  Hacer otro pedido
                </Button>
              </div>
            }
          >
            Tu intento anterior creó el pedido #{activeOrder.public_code} en{" "}
            {activeOrder.venue.name} ({statusLabels[activeOrder.status]}).
            Revisalo antes de pedir otra ronda.
          </Notice>
        )}
        {error && (
          <Notice
            tone="danger"
            title={
              error.code === "OFFLINE"
                ? "Sin conexión"
                : error.code === "VENUE_CAPACITY"
                  ? "La barra está llena"
                  : "No se hizo el pedido"
            }
            action={
              lineIssue && affected ? (
                <Button variant="secondary" size="sm" onClick={fixLine}>
                  {error.code === "OUT_OF_STOCK" ? (
                    `Quitar ${affected.name}`
                  ) : (
                    <>
                      Aceptar <Price amount={error.detail?.priceMinor ?? 0} />
                    </>
                  )}
                </Button>
              ) : lineIssue ? (
                <Link
                  className={buttonClass({ variant: "secondary", size: "sm" })}
                  href="/cart"
                >
                  Revisar carrito
                </Link>
              ) : error.code === "VENUE_CAPACITY" && member && !waiting ? (
                <Button
                  size="sm"
                  loading={joining}
                  onClick={() => void joinWaitlist()}
                >
                  Entrar en lista de espera
                </Button>
              ) : retryable || error.code === "OFFLINE" ? (
                <div className="row wrap">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void submit()}
                  >
                    Reintentar
                  </Button>
                  {retryable && (
                    <Link
                      className={buttonClass({ variant: "quiet", size: "sm" })}
                      href="/orders"
                    >
                      Consultar mis pedidos
                    </Link>
                  )}
                </div>
              ) : undefined
            }
          >
            {error.code === "CANCEL_COOLDOWN" && error.detail?.retryAt
              ? `Cancelaste varios pedidos seguidos. Podés volver a pedir a las ${formatClock(error.detail.retryAt)}. Tu carrito se conserva.`
              : affected && error.code === "OUT_OF_STOCK"
                ? `${affected.name} se agotó. Quitalo para pedir el resto.`
                : affected && error.code === "PRICE_CHANGED"
                  ? `${affected.name} cambió de precio. Revisá el total antes de pedir.`
                  : error.message}
            {retryable &&
              " Reintentar usa el mismo intento: no se duplica el pedido."}
          </Notice>
        )}
        {waiting && venueId && (
          <WaitlistPanel
            key={waiting.id ?? "waitlist"}
            venueId={venueId}
            entry={waiting}
            confirming={busy}
            onConfirm={() => void submit()}
            onLeave={() => setWaiting(null)}
          />
        )}
        {!waiting && (
          <div className="sticky-cta">
            <Button
              variant="brand"
              size="lg"
              block
              onClick={submit}
              disabled={
                !adult ||
                !policy ||
                !online ||
                !options ||
                (offersLocation(options.mode) && way === "location" && !choice)
              }
              loading={busy}
            >
              Pedir · <Price amount={Math.max(total - points * 100, 0)} />
            </Button>
            {options && offersLocation(options.mode) && way === "location" && (
              <p className="btn-note" aria-live="polite">
                {choice ? (
                  <>
                    <MapPin size={14} aria-hidden="true" />
                    {`Entrega: ${choice.text || "tu punto en el mapa"}`}
                  </>
                ) : options.map ? (
                  "Tocá el mapa donde estás para poder pedir."
                ) : (
                  `Elegí ${yourSpot(options.noun)} para poder pedir.`
                )}
              </p>
            )}
            {!online && (
              <p className="btn-note">
                Sin conexión: el pedido no se va a enviar.
              </p>
            )}
          </div>
        )}
      </div>
      <SessionExpiredSheet open={expired} next="/checkout" />
    </>
  );
}
