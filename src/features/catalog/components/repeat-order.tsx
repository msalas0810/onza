"use client";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { z } from "zod";
import type { Product, Venue } from "../server/queries";
import { addProduct, readCart, writeCart } from "@/features/orders/cart-store";
import { orderSchema } from "@/features/orders/schemas";
import { Notice } from "@/components/ui/primitives";

const VenueChangeDialog = dynamic(() => import("./venue-change-dialog"), {
  ssr: false,
});

type Line = { product: Product; quantity: number };

/**
 * «Pedir lo mismo»: vuelve a armar la ronda de un pedido anterior con los precios y la disponibilidad de la carta de hoy
 * (nunca con los del pedido viejo) y lleva a confirmar. Lo agotado o retirado se avisa acá y no se agrega.
 */
export function RepeatOrder({
  orderId,
  venue,
  products,
}: {
  orderId: string;
  venue: Venue;
  products: Product[];
}) {
  const router = useRouter();
  const started = useRef(false);
  const [lines, setLines] = useState<Line[] | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  const [conflict, setConflict] = useState(false);
  const [failed, setFailed] = useState(false);

  const apply = (ready: Line[], replace: boolean) => {
    if (replace) writeCart(null);
    for (const line of ready)
      if (!addProduct(line.product, venue, line.quantity)) {
        setConflict(true);
        return false;
      }
    return true;
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(`/api/orders?order=${encodeURIComponent(orderId)}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("order");
        const [previous] = z.array(orderSchema).parse(await response.json());
        if (!previous || previous.venue_id !== venue.id) throw new Error("order");
        const ready: Line[] = [];
        const gone: string[] = [];
        for (const item of previous.items) {
          const product = products.find((p) => p.id === item.product_id);
          if (product?.available) ready.push({ product, quantity: item.quantity });
          else gone.push(item.name_snapshot);
        }
        setMissing(gone);
        setLines(ready);
        if (!ready.length) return;
        const cart = readCart();
        // Un carrito de otro local no se vacía sin preguntar.
        if (cart && cart.venueId !== venue.id) return setConflict(true);
        apply(ready, false);
        if (!gone.length) router.replace("/checkout");
        else router.replace(`/v/${venue.slug}`, { scroll: false });
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) setFailed(true);
      }
    })();
    return () => controller.abort();
    // Una sola vez por pedido: la carta y el local no cambian mientras se arma la ronda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  if (failed)
    return (
      <Notice tone="warning" title="No pudimos repetir ese pedido">
        Elegí tus productos en la carta.
      </Notice>
    );
  return (
    <>
      {missing.length > 0 && lines && (
        <Notice tone="warning" title={lines.length ? "Agregamos lo que hay hoy" : "Nada de ese pedido está disponible hoy"}>
          {missing.length === 1 ? `${missing[0]} no está disponible.` : `No están disponibles: ${missing.join(", ")}.`}
          {lines.length > 0 && " Revisá tu ronda abajo y tocá «Revisar y pedir»."}
        </Notice>
      )}
      {conflict && lines && (
        <VenueChangeDialog
          venueName={venue.name}
          currentVenueName={readCart()?.venueName ?? "otro local"}
          onOpenChange={(open) => {
            if (open) return;
            setConflict(false);
            router.replace(`/v/${venue.slug}`, { scroll: false });
          }}
          onReplace={() => {
            setConflict(false);
            if (apply(lines, true)) router.replace(missing.length ? `/v/${venue.slug}` : "/checkout");
          }}
        />
      )}
    </>
  );
}
