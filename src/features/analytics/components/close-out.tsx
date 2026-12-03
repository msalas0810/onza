"use client";
import { useEffect, useState } from "react";
import { CircleAlert, CircleCheck, Hourglass } from "lucide-react";
import { z } from "zod";
import { Price, StatusBadge } from "@/components/ui/primitives";
import { closeState, financeReportSchema, issueLabels, openOrders, SLOW_MIN_ORDERS } from "../close-out";
import type { Period } from "../period";

const responseSchema = z.object({
  report: financeReportSchema,
  slow: z
    .object({
      timedOrders: z.number(),
      medianSeconds: z.number().nullable(),
      drinks: z.array(z.object({ name: z.string(), orders: z.number(), medianSeconds: z.number() })),
    })
    .nullable(),
});
type CloseData = z.infer<typeof responseSchema>;

const minutes = (seconds: number) => (seconds < 60 ? "<1 min" : `${Math.round(seconds / 60)} min`);
const SHOWN_ISSUES = 20;

/**
 * Cierre: ¿cuadra la caja? y ¿qué frenó la barra? Los montos son lo que el equipo marcó como cobrado; Onza no procesa pagos,
 * así que el neto se compara con la caja y el datáfono del local.
 */
export function CloseOut({ venueId, period, revision }: { venueId: string; period: Period; revision: string }) {
  const [data, setData] = useState<CloseData | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/summary?venue=${venueId}&from=${period.from}&to=${period.to}&view=close`, { signal: controller.signal, cache: "no-store" })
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
      <p className="notice warning" role="status">
        No pudimos calcular el cierre de este período. El resto del resumen sigue disponible.
      </p>
    );
  if (!data) return <div className="sk" style={{ height: 180 }} aria-label="Calculando el cierre" aria-busy="true" />;

  const { report, slow } = data;
  const state = closeState(report);
  const open = openOrders(report);
  const status = {
    empty: { tone: "neutral" as const, badge: "Sin pedidos", Icon: Hourglass, text: "No hubo pedidos en este período." },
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
          <dl className="close-figures">
            <div>
              <dt>Cobrado</dt>
              <dd>
                <Price amount={report.captured_minor} />
              </dd>
            </div>
            <div>
              <dt>Devuelto</dt>
              <dd>
                <Price amount={report.refunded_minor} />
              </dd>
            </div>
            <div className="total">
              <dt>Neto para comparar con la caja</dt>
              <dd>
                <Price amount={report.net_minor} />
              </dd>
            </div>
            {report.redeemed_minor > 0 && (
              <div>
                <dt>Pagado con puntos (no entra en caja)</dt>
                <dd>
                  <Price amount={report.redeemed_minor} />
                </dd>
              </div>
            )}
          </dl>
        )}
        {report.issues.length > 0 && (
          <ul className="rows close-issues" aria-label="Pedidos que no cuadran">
            {report.issues.slice(0, SHOWN_ISSUES).map((i) => (
              <li className="r wrap" key={`${i.order_code}-${i.kind}`}>
                <span className="grow">
                  <strong>
                    <span className="num">#{i.order_code}</span> · {issueLabels[i.kind].title}
                  </strong>
                  <span className="sub muted t-label">
                    {issueLabels[i.kind].action}
                    {period.from !== period.to && ` Noche del ${i.day}.`}
                  </span>
                </span>
                <Price amount={i.kind === "entregado_sin_cobro" || i.kind === "cobro_por_confirmar" ? i.total_minor : i.captured_minor} />
              </li>
            ))}
          </ul>
        )}
        {report.issues.length > SHOWN_ISSUES && (
          <p className="muted t-label">Se muestran {SHOWN_ISSUES}. El CSV trae todos los pedidos del período.</p>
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
                      <span className="sub muted t-label">en {d.orders} pedidos</span>
                    </span>
                    <span className="num">{minutes(d.medianSeconds)}</span>
                  </li>
                ))}
              </ol>
              <p className="hint">
                Mediana desde que se acepta hasta que queda listo, en los pedidos que incluyen cada producto (todos:{" "}
                {minutes(slow.medianSeconds ?? 0)}, {slow.timedOrders} pedidos). Un pedido con varios productos cuenta el mismo
                tiempo para todos.
              </p>
            </>
          ) : (
            <p className="muted">
              Todavía no alcanza para comparar: hacen falta al menos {SLOW_MIN_ORDERS} pedidos listos con el mismo producto
              {slow.timedOrders ? ` (hay ${slow.timedOrders} con tiempos).` : "."}
            </p>
          )}
        </section>
      )}
    </>
  );
}
