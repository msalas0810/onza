"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button, Checklist, StatusBadge, type ChecklistItem } from "@/components/ui/primitives";
import type { Venue } from "@/features/catalog/server/queries";
import type { Order } from "@/features/orders/types";
import { minutesSince, PREP_WARNING_MIN, slowPreparation } from "../attention";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

type Row = {
  key: string;
  tone: "warning" | "danger" | "neutral" | "success";
  text: string;
  detail?: string;
  action?: { label: string; href: string };
};

/**
 * «Ahora»: lo que necesita atención en este momento, con el atajo para resolverlo. Sale de los pedidos en vivo que ya
 * recibe el panel, sin consultas nuevas. Si el local está pausado o cerrado, se reanuda desde acá en un toque.
 */
export function NowPanel({
  venue,
  orders,
  soldOut,
  capacity,
  checklist,
  onResume,
}: {
  venue: Venue;
  orders: Order[];
  soldOut: number;
  /** Pedidos activos que admite el local a la vez (Capacidad). */
  capacity: number;
  /** Lo que conviene revisar antes de abrir; se muestra mientras el local está cerrado. */
  checklist: ChecklistItem[];
  onResume: () => Promise<boolean>;
}) {
  const [now, setNow] = useState(() => Date.now());
  const [resuming, setResuming] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const queued = orders.filter((o) => o.status === "queued");
  const preparing = orders.filter((o) => o.status === "preparing");
  const active = orders.filter((o) =>
    ["pending_authorization", "queued", "preparing", "ready"].includes(o.status),
  ).length;
  const ready = orders.filter((o) => o.status === "ready");
  const toBring = ready.filter((o) => o.fulfillment === "location");
  const incidents = orders.filter(
    (o) =>
      (o.payment_state === "captured" && o.status !== "delivered" && o.status !== "canceled") ||
      o.payment_state === "unknown",
  );
  // El que más lleva esperando, con su código para ubicarlo en la barra.
  const oldest = (list: Order[], at: (o: Order) => string) =>
    list.reduce<{ minutes: number; code: string }>(
      (worst, o) => {
        const minutes = minutesSince(at(o), now);
        return !worst.code || minutes > worst.minutes ? { minutes, code: o.public_code } : worst;
      },
      { minutes: 0, code: "" },
    );
  const waitQueued = oldest(queued, (o) => o.queued_at ?? o.created_at);
  const waitReady = oldest(ready, (o) => o.ready_at ?? o.created_at);

  const rows: Row[] = [];
  if (queued.length)
    rows.push({
      key: "queued",
      tone: waitQueued.minutes >= 3 ? "danger" : "warning",
      text: `${plural(queued.length, "pedido nuevo espera", "pedidos nuevos esperan")} aceptación`,
      detail: `El más viejo, #${waitQueued.code}, entró hace ${waitQueued.minutes} min. Tienen 5 minutos antes de vencer.`,
      action: { label: "Ir a la barra", href: `/staff/${venue.id}` },
    });
  if (ready.length)
    rows.push({
      key: "ready",
      tone: waitReady.minutes >= 10 ? "danger" : "warning",
      text: `${plural(ready.length, "pedido listo sin entregar", "pedidos listos sin entregar")}`,
      detail: `El más viejo, #${waitReady.code}, está listo hace ${waitReady.minutes} min.${toBring.length ? ` ${toBring.length} para llevar al lugar.` : ""}`,
      action: { label: "Ir a la barra", href: `/staff/${venue.id}` },
    });
  const slow = slowPreparation(orders, now);
  if (slow)
    rows.push({
      key: "slow",
      tone: slow.tone,
      text: `${plural(slow.count, "pedido lleva", "pedidos llevan")} más de ${PREP_WARNING_MIN} min en preparación`,
      detail: `El más atrasado, ${slow.worst} min. Si no da abasto, pausá los pedidos acá abajo.`,
      action: { label: "Ir a la barra", href: `/staff/${venue.id}` },
    });
  if (incidents.length)
    rows.push({
      key: "incidents",
      tone: "danger",
      text: plural(incidents.length, "incidencia de cobro o entrega", "incidencias de cobro o entrega"),
      detail: "Cobro sin entrega o resultado sin confirmar.",
      action: { label: "Revisar", href: `/admin/${venue.id}?tab=pedidos` },
    });
  if (soldOut)
    rows.push({
      key: "soldout",
      tone: "neutral",
      text: plural(soldOut, "producto agotado", "productos agotados"),
      detail: "Los clientes los ven como agotados.",
      action: { label: "Ver agotados", href: `/admin/${venue.id}?tab=ahora#agotados` },
    });

  const stopped = venue.open_state !== "open" || venue.paused;
  return (
    <section className="block-card" aria-labelledby="now-title">
      <div className="row between wrap">
        <h2 id="now-title">Ahora</h2>
        <StatusBadge tone={stopped ? "warning" : "success"}>
          {venue.open_state !== "open" ? "Local cerrado" : venue.paused ? "Pedidos pausados" : "Recibiendo pedidos"}
        </StatusBadge>
      </div>
      <dl className="now-strip">
        <div data-tone={queued.length ? "warning" : undefined}>
          <dt>Nuevos</dt>
          <dd>{queued.length}</dd>
        </div>
        <div>
          <dt>Preparando</dt>
          <dd>{preparing.length}</dd>
        </div>
        <div data-tone={ready.length ? "warning" : undefined}>
          <dt>Listos</dt>
          <dd>{ready.length}</dd>
        </div>
        <div data-tone={active >= capacity ? "danger" : undefined}>
          <dt>Activos</dt>
          <dd>
            {active}
            <span className="muted"> de {capacity}</span>
          </dd>
        </div>
      </dl>
      {stopped && (
        <div className="row between wrap now-stopped">
          <p className="grow">
            {venue.open_state !== "open"
              ? "El local está cerrado: los clientes no ven el menú."
              : "Los pedidos están pausados: los clientes ven el menú pero no pueden pedir."}
          </p>
          <Button
            size="sm"
            loading={resuming}
            onClick={async () => {
              setResuming(true);
              await onResume();
              setResuming(false);
            }}
          >
            {venue.open_state !== "open" ? "Abrir el local" : "Reanudar pedidos"}
          </Button>
        </div>
      )}
      {venue.open_state !== "open" && checklist.length > 0 && (
        <div className="open-checklist" aria-labelledby="checklist-title">
          <h3 id="checklist-title">Antes de abrir</h3>
          <Checklist items={checklist} />
        </div>
      )}
      {rows.length ? (
        <div className="rows">
          {rows.map((row) => (
            <div className="r wrap now-row" data-tone={row.tone} key={row.key}>
              <div className="grow">
                <strong>{row.text}</strong>
                {row.detail && <div className="sub muted t-label">{row.detail}</div>}
              </div>
              {row.action && (
                <Link className="btn secondary sm" href={row.action.href}>
                  {row.action.label}
                </Link>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="muted" role="status">
          {stopped ? "Sin pedidos pendientes." : "Todo en orden: no hay pedidos esperando ni incidencias."}
        </p>
      )}
    </section>
  );
}
