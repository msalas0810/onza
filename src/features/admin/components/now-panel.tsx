"use client";
import Link from "next/link";
import { useState } from "react";
import { useNow } from "@/lib/use-now";
import { Button, Checklist, Notice, StatusBadge, type ChecklistItem, ButtonLink } from "@/components/ui/primitives";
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
  feed = "ready",
  onRetry,
}: {
  venue: Venue;
  orders: Order[];
  /** Estado de la carga en vivo: mientras carga o si falló, las cifras no se muestran como ceros. */
  feed?: "loading" | "error" | "ready";
  onRetry?: () => void;
  soldOut: number;
  /** Pedidos activos que admite el local a la vez (Capacidad). */
  capacity: number;
  /** Lo que conviene revisar antes de abrir; se muestra mientras el local está cerrado. */
  checklist: ChecklistItem[];
  onResume: () => Promise<boolean>;
}) {
  const now = useNow();
  const [resuming, setResuming] = useState(false);
  // Cero solo cuando la carga terminó bien: si todavía carga o falló, «0» y «Todo en orden» serían falsos.
  const known = feed === "ready";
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

  // Cada aviso abre la lista que cuenta; la barra tiene una sola entrada, «Abrir barra», arriba del panel.
  const ordersHref = (estado?: string) => `/admin/${venue.id}?tab=pedidos${estado ? `&estado=${estado}` : ""}`;
  const rows: Row[] = [];
  if (queued.length)
    rows.push({
      key: "queued",
      tone: waitQueued.minutes >= 3 ? "danger" : "warning",
      text: `${plural(queued.length, "pedido nuevo espera", "pedidos nuevos esperan")} aceptación`,
      detail: `El más viejo, #${waitQueued.code}, entró hace ${waitQueued.minutes} min. Tienen 5 minutos antes de vencer.`,
      action: { label: "Ver nuevos", href: ordersHref("queued") },
    });
  if (ready.length)
    rows.push({
      key: "ready",
      tone: waitReady.minutes >= 10 ? "danger" : "warning",
      text: `${plural(ready.length, "pedido listo sin entregar", "pedidos listos sin entregar")}`,
      detail: `El más viejo, #${waitReady.code}, está listo hace ${waitReady.minutes} min.${toBring.length ? ` ${toBring.length} para llevar al lugar.` : ""}`,
      action: { label: "Ver listos", href: ordersHref("ready") },
    });
  const slow = slowPreparation(orders, now);
  if (slow)
    rows.push({
      key: "slow",
      tone: slow.tone,
      text: `${plural(slow.count, "pedido lleva", "pedidos llevan")} más de ${PREP_WARNING_MIN} min en preparación`,
      detail: `El más atrasado, ${slow.worst} min. Si no da abasto, pausá los pedidos acá abajo.`,
      action: { label: "Ver en preparación", href: ordersHref("preparing") },
    });
  if (incidents.length)
    rows.push({
      key: "incidents",
      tone: "danger",
      text: plural(incidents.length, "incidencia de cobro o entrega", "incidencias de cobro o entrega"),
      detail: "Cobro sin entrega o resultado sin confirmar.",
      action: { label: "Revisar", href: ordersHref("incident") },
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
  // Cada cifra abre los pedidos que la componen. El color sale de la edad del más viejo, no de la cantidad.
  const stats: {
    key: string;
    label: string;
    value: number;
    of?: number;
    tone?: "warning" | "danger";
    hint?: string;
    href: string;
  }[] = [
    {
      key: "queued",
      label: "Nuevos",
      value: queued.length,
      tone: queued.length ? (waitQueued.minutes >= 3 ? "danger" : "warning") : undefined,
      hint: queued.length ? `el más viejo, ${waitQueued.minutes} min` : undefined,
      href: ordersHref("queued"),
    },
    {
      key: "preparing",
      label: "Preparando",
      value: preparing.length,
      tone: slow?.tone,
      hint: slow ? `${slow.count} con demora` : undefined,
      href: ordersHref("preparing"),
    },
    {
      key: "ready",
      label: "Listos",
      value: ready.length,
      tone: ready.length ? (waitReady.minutes >= 10 ? "danger" : "warning") : undefined,
      hint: ready.length ? `el más viejo, ${waitReady.minutes} min` : undefined,
      href: ordersHref("ready"),
    },
    {
      key: "active",
      label: "Activos",
      value: active,
      of: capacity,
      tone: active >= capacity ? "danger" : undefined,
      href: ordersHref(),
    },
  ];
  return (
    <section className="block-card" aria-labelledby="now-title">
      <div className="row between wrap">
        <h2 id="now-title">Ahora</h2>
        <StatusBadge tone={stopped ? "warning" : "success"}>
          {venue.open_state !== "open" ? "Local cerrado" : venue.paused ? "Pedidos pausados" : "Recibiendo pedidos"}
        </StatusBadge>
      </div>
      {feed === "error" && (
        <Notice
          tone="danger"
          title="No pudimos cargar los pedidos"
          action={
            onRetry && (
              <Button size="sm" variant="secondary" onClick={onRetry}>
                Reintentar
              </Button>
            )
          }
        >
          Las cifras de abajo no están al día. Revisá la conexión; la barra sigue funcionando por su cuenta.
        </Notice>
      )}
      <dl className="now-strip" aria-label="Pedidos en este momento" aria-busy={feed === "loading" || undefined}>
        {stats.map((stat) => (
          <div key={stat.key} data-tone={known ? stat.tone : undefined}>
            <Link
              href={stat.href}
              prefetch={false}
              aria-label={known ? `${stat.label}: ${stat.value}. Ver pedidos` : `${stat.label}: sin dato. Ver pedidos`}
            >
              <dt>{stat.label}</dt>
              <dd>
                <span className="num">{known ? stat.value : "—"}</span>
                {stat.of !== undefined && <span className="of"> / {stat.of}</span>}
              </dd>
              {known && stat.hint && <span className="hint">{stat.hint}</span>}
            </Link>
          </div>
        ))}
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
      {!known ? (
        feed === "loading" && (
          <p className="muted" role="status">
            Cargando los pedidos de esta noche…
          </p>
        )
      ) : rows.length ? (
        <div className="rows">
          {rows.map((row) => (
            <div className="r wrap now-row" data-tone={row.tone} key={row.key}>
              <div className="grow">
                <strong>{row.text}</strong>
                {row.detail && <div className="sub muted t-label">{row.detail}</div>}
              </div>
              {row.action && (
                <ButtonLink variant="secondary" size="sm" href={row.action.href}>
                  {row.action.label}
                </ButtonLink>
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
