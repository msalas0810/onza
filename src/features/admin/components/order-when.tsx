"use client";
import { useEffect, useState } from "react";
import type { Order } from "@/features/orders/types";
import { minutesSince } from "../attention";

const clock = new Intl.DateTimeFormat("es-CR", { timeZone: "America/Costa_Rica", hour: "2-digit", minute: "2-digit" });
const OPEN: readonly string[] = ["pending_authorization", "queued", "preparing", "ready"];

/** Cuándo entró el pedido y, si sigue abierto, cuánto lleva esperando (se actualiza solo). */
export function OrderWhen({ order }: { order: Order }) {
  const [now, setNow] = useState(() => Date.now());
  const open = OPEN.includes(order.status);
  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [open]);
  const entered = order.queued_at ?? order.created_at;
  return (
    <p className="muted t-label" suppressHydrationWarning>
      Entró a las {clock.format(new Date(entered))}
      {order.status === "ready" && order.ready_at
        ? ` · listo hace ${minutesSince(order.ready_at, now)} min`
        : open && ` · hace ${minutesSince(entered, now)} min`}
    </p>
  );
}
