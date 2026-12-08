"use client";
import { useEffect, useState } from "react";
import {
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Hourglass,
} from "lucide-react";
import { z } from "zod";
import { Notice, Price, StatusBadge } from "@/components/ui/primitives";
import {
  closeOrderSchema,
  closeOrders,
  closeState,
  financeReportSchema,
  issueLabels,
  openOrders,
  pendingMinor,
  SLOW_MIN_ORDERS,
  type CloseFilter,
  type CloseOrder,
} from "../close-out";
import { statusLabels } from "@/features/orders/types";
import { formatClock, formatDayShort } from "@/lib/format";
import type { Period } from "../period";
import { fetchWithRetry } from "@/lib/fetch-retry";

const responseSchema = z.object({
  report: financeReportSchema,
  slow: z
    .object({
      timedOrders: z.number(),
      medianSeconds: z.number().nullable(),
      drinks: z.array(
        z.object({
          name: z.string(),
          orders: z.number(),
          medianSeconds: z.number(),
        }),
      ),
    })
    .nullable(),
  orders: z.array(closeOrderSchema).nullable().optional(),
  ordersTruncated: z.boolean().optional(),
});
type CloseData = z.infer<typeof responseSchema>;

const minutes = (seconds: number) =>
  seconds < 60 ? "<1 min" : `${Math.round(seconds / 60)} min`;
const SHOWN_ISSUES = 20;
const FILTER_TITLES: Record<CloseFilter, string> = {
  captured: "Pedidos cobrados",
  refunded: "Pedidos con devolución",
  pending: "Pedidos sin cobro marcado",
  issues: "Pedidos por revisar",
};

/** Una cifra del cierre que abre la lista de pedidos que la forman (sin lista disponible, solo el monto). */
function Figure({
  label,
  amount,
  filter,
  active,
  onPick,
  count,
}: {
  label: string;
  amount: number;
  filter?: CloseFilter;
  active?: boolean;
  onPick?: (filter: CloseFilter) => void;
  count?: number;
}) {
  if (!filter || !onPick)
    return (
      <div>
        <dt>{label}</dt>
        <dd>
          <Price amount={amount} />
        </dd>
      </div>
    );
  return (
    <div>
      <dt>
        <button
          type="button"
          className="close-figure-button"
          aria-pressed={active}
          aria-controls="close-orders"
          onClick={() => onPick(filter)}
        >
          {label}
          {count !== undefined && (
            <span className="muted">
              {" "}
              · {count === 1 ? "1 pedido" : `${count} pedidos`}
            </span>
          )}
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </dt>
      <dd>
        <Price amount={amount} />
      </dd>
    </div>
  );
}

function OrderRows({
  orders,
  multiNight,
}: {
  orders: CloseOrder[];
  multiNight: boolean;
}) {
  if (!orders.length)
    return <p className="muted">No hay pedidos en esta cifra.</p>;
  return (
    <ul className="rows close-orders">
      {orders.map((o) => (
        <li className="r wrap" key={o.code}>
          <span className="grow">
            <strong>
              <span className="num">#{o.code}</span> ·{" "}
              {statusLabels[o.status as keyof typeof statusLabels] ?? o.status}
            </strong>
            <span className="sub muted t-label">
              {multiNight ? `${formatDayShort(`${o.night}T12:00:00`)} · ` : ""}
              {formatClock(o.created_at)}
              {o.items ? ` · ${o.items}` : ""}
            </span>
          </span>
          <span className="close-order-amounts">
            <Price amount={o.total_minor} />
            {o.captured_minor > 0 && o.captured_minor !== o.total_minor && (
              <span className="sub muted t-label">
                Cobrado <Price amount={o.captured_minor} />
              </span>
            )}
            {o.refunded_minor > 0 && (
              <span className="sub muted t-label">
                Devuelto <Price amount={o.refunded_minor} />
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Cierre: ¿cuadra la caja? y ¿qué frenó la barra? Los montos son lo que el equipo marcó como cobrado; Onza no procesa pagos,
 * así que el neto se compara con la caja y el datáfono del local.
 */
export function CloseOut({
  venueId,
  period,
  revision,
}: {
  venueId: string;
  period: Period;
  revision: string;
}) {
  const [data, setData] = useState<CloseData | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<CloseFilter | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetchWithRetry(
      `/api/summary?venue=${venueId}&from=${period.from}&to=${period.to}&view=close`,
      { signal: controller.signal, cache: "no-store" },
    )
      .then(async (response) => {
        if (!response.ok) throw new Error();
        setData(responseSchema.parse(await response.json()));
        setFailed(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setData(null);
          setFailed(true);
        }
      });
    return () => controller.abort();
  }, [venueId, period.from, period.to, revision]);

  if (failed)
    return (
      <Notice tone="warning">
        No pudimos calcular el cierre de este período. El resto del resumen
        sigue disponible.
      </Notice>
    );
  if (!data)
    return (
      <div
        className="sk"
        style={{ height: 180 }}
        aria-label="Calculando el cierre"
        aria-busy="true"
      />
    );

  const { report, slow } = data;
  const orders = data.orders ?? null;
  const issueCodes = new Set(report.issues.map((i) => i.order_code));
  const pick = orders
    ? (f: CloseFilter) => setFilter((current) => (current === f ? null : f))
    : undefined;
  const countOf = (f: CloseFilter) =>
    orders ? closeOrders(f, orders, issueCodes).length : undefined;
  const multiNight = period.from !== period.to;
  const state = closeState(report);
  const open = openOrders(report);
  const status = {
    empty: {
      tone: "neutral" as const,
      badge: "Sin pedidos",
      Icon: Hourglass,
      text: "No hubo pedidos en este período.",
    },
    balanced: {
      tone: "success" as const,
      badge: "Cuadra",
      Icon: CircleCheck,
      text: "Todo lo entregado quedó cobrado y no hay cobros sin entrega.",
    },
    open: {
      tone: "warning" as const,
      badge: open === 1 ? "1 abierto" : `${open} abiertos`,
      Icon: Hourglass,
      text: `${open === 1 ? "Queda 1 pedido" : `Quedan ${open} pedidos`} sin entregar ni cerrar. Resolvelos antes de contar la caja.`,
    },
    issues: {
      tone: "danger" as const,
      badge: `${report.issues.length} por revisar`,
      Icon: CircleAlert,
      text: `${report.issues.length === 1 ? "Hay 1 pedido que no cuadra" : `Hay ${report.issues.length} pedidos que no cuadran`}${open ? ` y ${open} sin cerrar` : ""}.`,
    },
  }[state];

  return (
    <>
      <section className="block-card stack" aria-labelledby="close-title">
        <div className="row between wrap">
          <h3 id="close-title">Cierre de caja</h3>
          <StatusBadge tone={status.tone}>{status.badge}</StatusBadge>
        </div>
        <p className="close-status" data-tone={status.tone} role="status">
          <status.Icon size={18} aria-hidden="true" />
          <span>{status.text}</span>
        </p>
        {state !== "empty" && (
          <>
            <dl className="close-figures">
              <Figure
                label="Cobrado"
                amount={report.captured_minor}
                filter="captured"
                active={filter === "captured"}
                onPick={pick}
                count={countOf("captured")}
              />
              <Figure
                label="Devuelto"
                amount={report.refunded_minor}
                filter="refunded"
                active={filter === "refunded"}
                onPick={pick}
                count={countOf("refunded")}
              />
              {orders && (
                <Figure
                  label="Pendiente de cobro"
                  amount={pendingMinor(orders)}
                  filter="pending"
                  active={filter === "pending"}
                  onPick={pick}
                  count={countOf("pending")}
                />
              )}
              <div className="total">
                <dt>Neto para comparar con la caja</dt>
                <dd>
                  <Price amount={report.net_minor} />
                </dd>
              </div>
              {report.redeemed_minor > 0 && (
                <Figure
                  label="Pagado con puntos (no entra en caja)"
                  amount={report.redeemed_minor}
                />
              )}
            </dl>
            <p className="hint">
              Neto = cobrado − devuelto. Cada pedido cuenta en su noche (de
              06:00 a 06:00, hora de Costa Rica), aunque la devolución se
              registre después. Montos en colones, marcados por la barra: Onza
              no cobra.
            </p>
            {orders && report.issues.length > 0 && (
              <button
                type="button"
                className="close-figure-button"
                aria-pressed={filter === "issues"}
                aria-controls="close-orders"
                onClick={() => pick?.("issues")}
              >
                Ver los{" "}
                {report.issues.length === 1
                  ? "pedido"
                  : `${report.issues.length} pedidos`}{" "}
                por revisar
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            )}
            {orders && filter && (
              <section
                id="close-orders"
                className="stack tight close-orders-panel"
                aria-live="polite"
                aria-labelledby="close-orders-title"
              >
                <div className="row between wrap">
                  <h4 id="close-orders-title">{FILTER_TITLES[filter]}</h4>
                  <button
                    type="button"
                    className="btn ghost sm"
                    onClick={() => setFilter(null)}
                  >
                    Cerrar
                  </button>
                </div>
                <OrderRows
                  orders={closeOrders(filter, orders, issueCodes)}
                  multiNight={multiNight}
                />
                {data.ordersTruncated && (
                  <p className="muted t-label">
                    Se muestran los pedidos más recientes. El CSV trae todos los
                    del período.
                  </p>
                )}
              </section>
            )}
          </>
        )}
        {report.issues.length > 0 && (
          <ul className="rows close-issues" aria-label="Pedidos que no cuadran">
            {report.issues.slice(0, SHOWN_ISSUES).map((i) => (
              <li className="r wrap" key={`${i.order_code}-${i.kind}`}>
                <span className="grow">
                  <strong>
                    <span className="num">#{i.order_code}</span> ·{" "}
                    {issueLabels[i.kind].title}
                  </strong>
                  <span className="sub muted t-label">
                    {issueLabels[i.kind].action}
                    {period.from !== period.to && ` Noche del ${i.day}.`}
                  </span>
                </span>
                <Price
                  amount={
                    i.kind === "entregado_sin_cobro" ||
                    i.kind === "cobro_por_confirmar"
                      ? i.total_minor
                      : i.captured_minor
                  }
                />
              </li>
            ))}
          </ul>
        )}
        {report.issues.length > SHOWN_ISSUES && (
          <p className="muted t-label">
            Se muestran {SHOWN_ISSUES}. El CSV trae todos los pedidos del
            período.
          </p>
        )}
      </section>
      {slow && (
        <section className="block-card stack" aria-labelledby="slow-title">
          <div className="row between wrap">
            <h3 id="slow-title">Lo que más tarda</h3>
            <StatusBadge plain>Estimación</StatusBadge>
          </div>
          {slow.drinks.length ? (
            <>
              <ol className="rows slow-list">
                {slow.drinks.map((d) => (
                  <li className="r" key={d.name}>
                    <span className="grow">
                      <strong>{d.name}</strong>
                      <span className="sub muted t-label">
                        en {d.orders} pedidos
                      </span>
                    </span>
                    <span className="num">{minutes(d.medianSeconds)}</span>
                  </li>
                ))}
              </ol>
              <p className="hint">
                Mediana desde que se acepta hasta que queda listo, en los
                pedidos que incluyen cada producto (todos:{" "}
                {minutes(slow.medianSeconds ?? 0)}, {slow.timedOrders} pedidos).
                Un pedido con varios productos cuenta el mismo tiempo para
                todos.
              </p>
            </>
          ) : (
            <p className="muted">
              Todavía no alcanza para comparar: hacen falta al menos{" "}
              {SLOW_MIN_ORDERS} pedidos listos con el mismo producto
              {slow.timedOrders
                ? ` (hay ${slow.timedOrders} con tiempos).`
                : "."}
            </p>
          )}
        </section>
      )}
    </>
  );
}
