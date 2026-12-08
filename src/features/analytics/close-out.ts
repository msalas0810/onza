import { z } from "zod";

/** Respuesta de `venue_finance_report` (migración 041): solo lo que usa el cierre del local. */
export const financeReportSchema = z.object({
  orders: z.number(),
  delivered_orders: z.number(),
  canceled_orders: z.number(),
  captured_minor: z.number(),
  refunded_minor: z.number(),
  net_minor: z.number(),
  redeemed_minor: z.number(),
  issues: z.array(
    z.object({
      kind: z.enum([
        "entregado_sin_cobro",
        "cobrado_sin_entrega",
        "cobro_por_confirmar",
        "monto_distinto",
      ]),
      order_code: z.string(),
      total_minor: z.number(),
      captured_minor: z.number(),
      day: z.string(),
    }),
  ),
});
export type FinanceReport = z.infer<typeof financeReportSchema>;

export const issueLabels: Record<
  FinanceReport["issues"][number]["kind"],
  { title: string; action: string }
> = {
  entregado_sin_cobro: {
    title: "Entregado sin cobro marcado",
    action: "Confirmá si se cobró en la barra.",
  },
  cobrado_sin_entrega: {
    title: "Cobrado y no entregado",
    action: "Devolvé el dinero y registrá la devolución en Pedidos.",
  },
  cobro_por_confirmar: {
    title: "Cobro sin confirmar",
    action: "Verificalo antes de volver a cobrar.",
  },
  monto_distinto: {
    title: "Cobrado distinto del total",
    action: "Compará con el comprobante.",
  },
};

export type CloseState = "empty" | "issues" | "open" | "balanced";

/** Pedidos que siguen abiertos: ni entregados ni cerrados sin entrega. */
export const openOrders = (r: FinanceReport) =>
  Math.max(0, r.orders - r.delivered_orders - r.canceled_orders);

/** Lo primero que se resuelve: lo que no cuadra; después lo que sigue abierto. */
export function closeState(r: FinanceReport): CloseState {
  if (r.orders === 0) return "empty";
  if (r.issues.length) return "issues";
  return openOrders(r) ? "open" : "balanced";
}

export type TimedOrder = {
  preparing_at: string | null;
  ready_at: string | null;
  items: string | null;
};
export type SlowDrink = { name: string; orders: number; medianSeconds: number };

/** Con menos pedidos que esto, la mediana de un producto no dice nada. */
export const SLOW_MIN_ORDERS = 3;

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/** `items` llega como «2× Mojito; 1× Cerveza». Se corta solo antes de otra cantidad, así un «;» en un nombre no parte nada. */
export const itemNames = (items: string | null) =>
  (items ?? "")
    .split(/; (?=\d+× )/)
    .map((part) => part.replace(/^\d+× /, "").trim())
    .filter(Boolean);

/**
 * Estimación de qué productos frenan la barra: mediana de preparación (aceptado → listo) de los pedidos que incluyen cada uno.
 * En un pedido con varios productos todos cargan el mismo tiempo: sirve para sospechar, no para medir un trago aislado.
 */
export function slowDrinks(orders: readonly TimedOrder[], limit = 5) {
  const all: number[] = [];
  const byName = new Map<string, number[]>();
  for (const order of orders) {
    if (!order.preparing_at || !order.ready_at) continue;
    const seconds =
      (Date.parse(order.ready_at) - Date.parse(order.preparing_at)) / 1000;
    if (!Number.isFinite(seconds) || seconds < 0) continue;
    all.push(seconds);
    for (const name of new Set(itemNames(order.items))) {
      const list = byName.get(name);
      if (list) list.push(seconds);
      else byName.set(name, [seconds]);
    }
  }
  const drinks: SlowDrink[] = [...byName]
    .filter(([, list]) => list.length >= SLOW_MIN_ORDERS)
    .map(([name, list]) => ({
      name,
      orders: list.length,
      medianSeconds: median(list),
    }))
    .sort(
      (a, b) =>
        b.medianSeconds - a.medianSeconds ||
        b.orders - a.orders ||
        a.name.localeCompare(b.name, "es"),
    )
    .slice(0, limit);
  return {
    timedOrders: all.length,
    medianSeconds: all.length ? median(all) : null,
    drinks,
  };
}
export type SlowDrinks = ReturnType<typeof slowDrinks>;

/** Un pedido del período, tal como lo necesita el cierre para explicar cada cifra (sin datos de quien pidió). */
export const closeOrderSchema = z.object({
  code: z.string(),
  status: z.string(),
  night: z.string(),
  created_at: z.string(),
  delivered_at: z.string().nullable(),
  total_minor: z.number(),
  captured_minor: z.number(),
  refunded_minor: z.number(),
  items: z.string().nullable(),
});
export type CloseOrder = z.infer<typeof closeOrderSchema>;

/** Cifras del cierre que se pueden abrir para ver los pedidos que las forman. */
export type CloseFilter = "captured" | "refunded" | "pending" | "issues";

const CLOSED = new Set(["canceled", "expired", "uncollected"]);

/** Pendiente de cobro: pedido que sigue vivo o ya se entregó, sin cobro marcado. Lo cancelado o vencido no se cobra. */
export const isPending = (o: CloseOrder) =>
  !CLOSED.has(o.status) && o.captured_minor === 0;

/** Pedidos que explican una cifra. «Por revisar» son los que la base marcó como incidencia (por código de pedido). */
export function closeOrders(
  filter: CloseFilter,
  orders: readonly CloseOrder[],
  issueCodes: ReadonlySet<string>,
) {
  switch (filter) {
    case "captured":
      return orders.filter((o) => o.captured_minor > 0);
    case "refunded":
      return orders.filter((o) => o.refunded_minor > 0);
    case "pending":
      return orders.filter(isPending);
    case "issues":
      return orders.filter((o) => issueCodes.has(o.code));
  }
}

/** Suma de lo que falta cobrar (total de cada pedido pendiente). */
export const pendingMinor = (orders: readonly CloseOrder[]) =>
  orders.filter(isPending).reduce((sum, o) => sum + o.total_minor, 0);
