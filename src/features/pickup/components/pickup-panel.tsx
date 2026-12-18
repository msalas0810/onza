"use client";
import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCheck,
  Keyboard,
  MapPin,
  ScanLine,
} from "lucide-react";
import { Button, Price, Notice } from "@/components/ui/primitives";
import { ProductImage } from "@/features/catalog/components/product-image";
import { productImageSrc } from "@/features/catalog/product-image-src";
import { CommandError, sendCommand } from "@/features/orders/client-api";
import { formatClock } from "@/lib/clock";
import { type Order } from "@/features/orders/types";
import { orderSchema } from "@/features/orders/schemas";
import { formatPickupCode, isPickupCode, normalizePickupCode } from "../code";
import { placePhrase, spotText } from "@/features/delivery/types";
import { OrderMapButton } from "@/features/delivery/components/order-map-button";

import { canUseCamera, createQrReader } from "../qr-reader";

/** Pide la cámara trasera. Llamarla dentro del toque en «Validar retiro»: Safari exige un gesto para abrirla. */
export function startCamera(): Promise<MediaStream> | null {
  if (!navigator.mediaDevices?.getUserMedia) return null;
  return navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: "environment" } },
    audio: false,
  });
}

/**
 * Retiro en la barra. Contra el servidor no cambia nada: resolver (asigna el retiro a esta sesión) → cobro en el local →
 * entrega física. El escaneo solo identifica el pedido. La confirmación es un solo toque («Cobré ₡… y entregué») que envía
 * las dos órdenes existentes en secuencia: si el cobro no queda confirmado, la entrega no se envía.
 * - Escáner primero; «Ingresar código» siempre visible. Si falla el permiso, la cámara o no hay detector, pasa al código
 *   manual sin perder el contexto.
 * - Un retiro interrumpido se retoma (resumeOrderId) sin volver a cobrar: la captura es idempotente en el servidor.
 */
export function PickupPanel({
  venueId,
  camera,
  resumeOrderId,
  onChanged,
  onDone,
}: {
  venueId: string;
  /** Cámara pedida desde el gesto que abrió el panel; null abre directo en código manual. */
  camera: Promise<MediaStream> | null;
  resumeOrderId?: string | null;
  onChanged: () => void;
  onDone: () => void;
}) {
  const [mode, setMode] = useState<"scan" | "manual" | "order">(
    resumeOrderId ? "order" : camera ? "scan" : "manual",
  );
  const [stream, setStream] = useState<Promise<MediaStream> | null>(camera);
  const [scanNote, setScanNote] = useState(
    camera ? "" : "Ingresá el código privado del cliente.",
  );
  const [code, setCode] = useState("");
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState("");
  // «Ya usado» (el pedido ya se entregó) no es lo mismo que un código inválido: se ve distinto.
  const [used, setUsed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [delivered, setDelivered] = useState(false);
  const lock = useRef(false);
  const video = useRef<HTMLVideoElement | null>(null);
  const field = useRef<HTMLInputElement | null>(null);

  // Cámara y lectura del QR. Se detiene al salir del modo escáner, al validar o al cerrar.
  useEffect(() => {
    if (mode !== "scan" || !stream) return;
    const element = video.current;
    let stopped = false;
    let active: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const fallback = (note: string) => {
      if (stopped) return;
      setScanNote(note);
      setMode("manual");
    };
    stream
      .then(async (media) => {
        active = media;
        if (stopped) return;
        if (!video.current) return;
        video.current.srcObject = media;
        await video.current.play().catch(() => undefined);
        const reader = await createQrReader();
        if (stopped) return;
        const tick = async () => {
          if (stopped || !video.current) return;
          try {
            const found = await reader.read(video.current);
            if (found?.startsWith("onza:")) {
              void resolve({ token: found.slice(5) });
              return;
            }
          } catch {
            /* El cuadro todavía no está listo o no se pudo leer; se reintenta. */
          }
          timer = setTimeout(() => void tick(), 250);
        };
        void tick();
      })
      .catch(() =>
        fallback(
          "No pudimos usar la cámara. Ingresá el código privado del cliente.",
        ),
      );
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      active?.getTracks().forEach((track) => track.stop());
      if (element) element.srcObject = null;
    };
    // resolve es estable para este propósito: solo cambia el estado del panel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, stream]);

  useEffect(() => {
    if (mode === "manual") field.current?.focus();
  }, [mode]);

  // Retomar un retiro ya validado (por ejemplo, tras cortarse la red entre el cobro y la entrega).
  useEffect(() => {
    if (!resumeOrderId) return;
    let closed = false;
    void sendCommand({ action: "get", orderId: resumeOrderId })
      .then((data) => {
        if (closed) return;
        setError("");
        setOrder(orderSchema.parse(data));
      })
      .catch(() => {
        if (!closed) setError("No pudimos retomar el retiro. Volvé a consultar.");
      });
    return () => {
      closed = true;
    };
  }, [resumeOrderId]);

  async function resolve(input: { token: string } | { code: string }) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setUsed(false);
    try {
      const next = orderSchema.parse(
        await sendCommand({ action: "resolve", venueId, ...input }),
      );
      setOrder(next);
      setDelivered(false);
      setCode("");
      setMode("order");
    } catch (e) {
      setUsed(e instanceof CommandError && e.code === "ALREADY_DELIVERED");
      setError(e instanceof Error ? e.message : "No pudimos validar el retiro.");
      if (mode === "scan" && "token" in input) setMode("manual");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  async function reconcile() {
    if (!order?.claim_id || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      setOrder(
        orderSchema.parse(
          await sendCommand({ action: "reconcile", orderId: order.id, claimId: order.claim_id }),
        ),
      );
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "La operación no pudo confirmarse.");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  /**
   * Un toque: cobro en el local (si falta) y entrega física, con las órdenes de siempre. Cada paso espera la respuesta del
   * servidor; un cobro sin confirmar detiene la entrega y deja «Consultar resultado del cobro». La captura es idempotente,
   * así que reintentar después de un corte no cobra dos veces.
   */
  async function handoff() {
    if (!order?.claim_id || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    const claim = { orderId: order.id, claimId: order.claim_id, physicalHandoff: true };
    try {
      let current = order;
      if (current.payment_state === "authorized") {
        current = orderSchema.parse(await sendCommand({ action: "capture", ...claim }));
        setOrder(current);
      }
      if (current.payment_state !== "captured") {
        setError(
          current.capture_state === "declined"
            ? "El cobro fue rechazado. No entregues."
            : "El cobro no quedó confirmado. No entregues: consultá el resultado.",
        );
        return;
      }
      const next = orderSchema.parse(await sendCommand({ action: "complete", ...claim }));
      setOrder(next);
      if (next.status === "delivered") setDelivered(true);
    } catch (e) {
      setUsed(e instanceof CommandError && e.code === "ALREADY_DELIVERED");
      setError(e instanceof Error ? e.message : "La operación no pudo confirmarse.");
    } finally {
      onChanged();
      setBusy(false);
      lock.current = false;
    }
  }
  const restart = (scan: boolean) => {
    setOrder(null);
    setError("");
    setUsed(false);
    setDelivered(false);
    setScanNote("");
    if (scan && canUseCamera()) {
      setStream(startCamera());
      setMode("scan");
    } else {
      if (scan) setScanNote("Este navegador no permite usar la cámara. Ingresá el código privado del cliente o abrí el enlace en Safari o Chrome.");
      setMode("manual");
    }
  };

  if (order && delivered)
    return (
      <div className="stack">
        <div className="result ok" role="status">
          <span className="big">
            <svg className="ico anim-check" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20 6 9 17l-5-5" />
            </svg>
          </span>
          <strong className="t-heading">
            Entregado #{order.public_code}
            {order.fulfillment === "location" && ` en ${spotText(order)}`}
          </strong>
          <span>
            {order.items.map((i) => `${i.quantity}× ${i.name_snapshot}`).join(", ")}
          </span>
        </div>
        <Button size="lg" block onClick={onDone}>
          Volver a la cola
        </Button>
        <Button variant="quiet" block onClick={() => restart(true)}>
          Validar otro retiro
        </Button>
      </div>
    );

  if (mode === "scan")
    return (
      <div className="stack">
        <div className="scanner">
          <video ref={video} muted playsInline aria-label="Vista de cámara para leer el QR" />
          <span className="scanner-frame" aria-hidden="true" />
        </div>
        <p className="muted t-label center" role="status">
          {busy ? "Validando…" : "Apuntá al QR del ticket del cliente."}
        </p>
        <Button variant="secondary" size="lg" block onClick={() => setMode("manual")}>
          <Keyboard size={20} aria-hidden="true" />
          Ingresar código
        </Button>
      </div>
    );

  if (mode === "manual")
    return (
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (isPickupCode(code)) void resolve({ code: normalizePickupCode(code) });
        }}
      >
        {scanNote && <Notice tone="warning">{scanNote}</Notice>}
        <label className="field">
          <span>Código privado</span>
          <input
            ref={field}
            className="code-input pickup-code-field"
            placeholder="AB12 CD34 EF56"
            value={code}
            inputMode="text"
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            maxLength={20}
            aria-describedby="pickup-code-hint"
            onChange={(e) => setCode(formatPickupCode(e.target.value))}
            onPaste={(e) => {
              e.preventDefault();
              setCode(formatPickupCode(e.clipboardData.getData("text")));
            }}
          />
          <span className="hint" id="pickup-code-hint">
            12 caracteres del ticket del cliente. El número del pedido no sirve.
          </span>
        </label>
        {error && (
          <div className={`result ${used ? "used" : "bad"}`} role="alert">
            {used ? <CheckCheck size={24} aria-hidden="true" /> : <AlertCircle size={24} aria-hidden="true" />}
            <div className="stack tight">
              <strong>{used ? "Ya entregado" : "Código no válido"}</strong>
              <span>{error}</span>
            </div>
          </div>
        )}
        <Button type="submit" size="lg" block loading={busy} disabled={!isPickupCode(code)}>
          Validar
        </Button>
        <Button type="button" variant="quiet" block onClick={() => restart(true)}>
          <ScanLine size={20} aria-hidden="true" />
          Escanear QR
        </Button>
      </form>
    );

  // Pedido identificado: qué es y adónde va → un toque para cobrar en el local y entregar.
  const captured = order?.payment_state === "captured";
  const inProgress = busy || captured || order?.payment_state === "unknown";
  const failure = error && (
    <div className={`result ${used ? "used" : "bad"}`} role="alert">
      {used ? <CheckCheck size={24} aria-hidden="true" /> : <AlertCircle size={24} aria-hidden="true" />}
      <div className="stack tight">
        <strong>{used ? "Ya entregado" : "No se puede entregar"}</strong>
        <span>{error}</span>
      </div>
    </div>
  );
  return (
    <section className="stack" aria-live="polite">
      {!order ? (
        (failure ?? <p role="status">Consultando el retiro…</p>)
      ) : (
        <>
          <div className="pickup-summary">
            <div className="row between">
              <strong className="num">#{order.public_code}</strong>
              <Price amount={order.total_minor} />
            </div>
            {order.fulfillment === "location" && (
              <p className="where-line" role="status">
                <MapPin size={16} aria-hidden="true" />
                Entregar {placePhrase(order, "en")}
              </p>
            )}
            {order.fulfillment === "location" && <OrderMapButton order={order} />}
            <ul className="pickup-items">
              {order.items.map((i) => (
                <li key={i.id}>
                  <span className="thumb">
                    <ProductImage
                      name={i.name_snapshot}
                      src={productImageSrc({ image_url: i.image_url ?? null, photo_path: i.photo_path ?? null })}
                    />
                  </span>
                  <span className="q">{i.quantity}×</span>
                  <span className="grow">{i.name_snapshot}</span>
                </li>
              ))}
            </ul>
          </div>
          {order.status === "delivered" ? (
            <div className="result used" role="alert">
              <CheckCheck size={24} aria-hidden="true" />
              <div className="stack tight">
                <strong>Ya entregado</strong>
                <span>
                  #{order.public_code} se entregó
                  {order.delivered_at ? ` a las ${formatClock(order.delivered_at)}` : ""}
                  {order.delivered_by_name ? ` (${order.delivered_by_name})` : ""}. No cobres ni entregues otra vez.
                </span>
              </div>
            </div>
          ) : order.claimed_elsewhere ? (
            <Notice tone="warning">
              Otra persona está atendiendo este retiro. Solo esa sesión puede entregar.
            </Notice>
          ) : order.capture_state === "declined" ? (
            <Notice tone="danger">
              Captura rechazada. No entregues. Pedile al supervisor la cancelación y la anulación de la reserva.
            </Notice>
          ) : order.payment_state === "unknown" ? (
            <>
              <Notice tone="danger">
                No entregues: el cobro no está confirmado. El retiro sigue asignado a esta sesión.
              </Notice>
              <Button variant="secondary" size="lg" block loading={busy} onClick={() => void reconcile()}>
                Consultar resultado del cobro
              </Button>
            </>
          ) : order.payment_state === "authorized" || captured ? (
            <div className="handoff stack tight">
              <p className="muted t-label">
                {captured
                  ? "Pago registrado. Falta confirmar la entrega."
                  : "Onza no cobra: cobrá en el local y entregá el pedido completo."}
                {order.fulfillment === "location" && ` Va a ${spotText(order)}.`}
              </p>
              <Button size="lg" block variant="success" loading={busy} onClick={() => void handoff()}>
                <Check size={20} aria-hidden="true" />
                {captured ? (
                  "Confirmar entrega"
                ) : (
                  <>
                    Cobré <Price amount={order.total_minor} /> y entregué
                  </>
                )}
              </Button>
            </div>
          ) : (
            <Notice tone="warning">
              Este pedido no está listo para entregar. Revisá su estado en la cola.
            </Notice>
          )}
          {failure}
        </>
      )}
      {inProgress && order?.status !== "delivered" ? (
        <p className="hint center">
          Si se corta la conexión, cerrá y tocá «Retomar entrega»: no se cobra dos veces.
        </p>
      ) : (
        <Button variant="quiet" onClick={() => restart(true)}>
          <ArrowLeft size={18} aria-hidden="true" />
          Validar otro código
        </Button>
      )}
    </section>
  );
}
