"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { z } from "zod";
import { orderSchema } from "../schemas";
import { orderStatusLabel, type Order } from "../types";

const ACTIVE = ["pending_authorization", "queued", "preparing", "ready"];
/** Primero lo que se puede retirar; después lo más reciente. */
const priority = (a: Order, b: Order) =>
  Number(b.status === "ready") - Number(a.status === "ready") ||
  b.created_at.localeCompare(a.created_at);

/**
 * Pedido en curso a un toque desde Explorar o la carta: al volver a abrir Onza se retoma sin pasar por Pedidos. Una consulta
 * al abrir y otra al volver a la pestaña (sin canal en vivo: el seguimiento completo está en el pedido).
 */
export function ActiveOrderStrip({ venueId }: { venueId?: string }) {
  const [orders, setOrders] = useState<Order[]>([]);
  useEffect(() => {
    let live = true;
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const response = await fetch("/api/orders", { cache: "no-store" });
        if (!response.ok) return;
        const list = z.array(orderSchema).parse(await response.json());
        if (live) setOrders(list.filter((o) => ACTIVE.includes(o.status)).sort(priority));
      } catch {
        /* Sin datos no se muestra nada: Pedidos sigue disponible en la barra de abajo. */
      }
    };
    void load();
    document.addEventListener("visibilitychange", load);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", load);
    };
  }, []);
  // En la carta de un local, solo los pedidos de ese local.
  const shown = venueId ? orders.filter((o) => o.venue_id === venueId) : orders;
  const order = shown[0];
  if (!order) return null;
  const ready = order.status === "ready";
  return (
    <Link
      className="active-order"
      data-ready={ready || undefined}
      href={`/orders/${order.id}`}
      aria-label={`Pedido #${order.public_code} en ${order.venue.name}: ${orderStatusLabel(order)}. ${ready ? "Ver ticket" : "Ver pedido"}`}
    >
      <span className="dot" aria-hidden="true" />
      <span className="grow">
        <span className="what">
          {orderStatusLabel(order)}
          {shown.length > 1 && ` · ${shown.length} pedidos en curso`}
        </span>
        <span className="where">
          #{order.public_code} · {order.venue.name}
        </span>
      </span>
      <span className="go">
        {ready ? "Ver ticket" : "Ver pedido"}
        <ChevronRight size={16} aria-hidden="true" />
      </span>
    </Link>
  );
}
