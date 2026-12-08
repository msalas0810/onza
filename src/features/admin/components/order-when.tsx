"use client";
import { formatClock } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import type { Order } from "@/features/orders/types";
import { minutesSince } from "../attention";

const OPEN: readonly string[] = ["pending_authorization", "queued", "preparing", "ready"];

/** Cuándo entró el pedido y, si sigue abierto, cuánto lleva esperando (se actualiza solo). */
export function OrderWhen({ order }: { order: Order }) {
  const now = useNow();
  const open = OPEN.includes(order.status);
  const entered = order.queued_at ?? order.created_at;
  return (
    <p className="muted t-label" suppressHydrationWarning>
      Entró a las {formatClock(entered)}
      {order.status === "ready" && order.ready_at
        ? ` · listo hace ${minutesSince(order.ready_at, now)} min`
        : open && ` · hace ${minutesSince(entered, now)} min`}
    </p>
  );
}
