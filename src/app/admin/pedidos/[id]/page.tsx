import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePlatformPage } from "@/lib/platform/page-guard";
import { PlatformShell } from "@/features/platform/components/platform-shell";
import { CHANNEL_LABELS, ORDER_STATUS_LABELS, ORIGIN_LABELS, type OrderDetail } from "@/features/platform/admin-types";
import { PAYMENT_LABELS, percent } from "@/features/platform/billing-types";
import { formatCrc, formatDate } from "@/features/platform/types";
import { DeleteOrderButton } from "@/features/platform/components/delete-order-button";
import styles from "@/features/platform/components/platform.module.css";

export const dynamic = "force-dynamic";

/** Ficha de un pedido: artículos, línea de tiempo, pago con sus operaciones y comisión. Es el destino de cada cifra financiera. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { db, email } = await requirePlatformPage(`/admin/pedidos/${id}`);
  const { data, error } = await db.rpc("platform_order_get", { p_id: id });
  if (error) {
    if (error.message.includes("NOT_FOUND")) notFound();
    throw new Error(error.message);
  }
  const d = data as unknown as OrderDetail;
  const o = d.order;
  const p = d.payment;
  return (
    <PlatformShell active="pedidos" email={email} trail={[{ label: `#${o.public_code}` }]}>
      <div className={styles.head}>
        <h1 className="title-dot">Pedido #{o.public_code}</h1>
        <span className={styles.badge}>{ORDER_STATUS_LABELS[o.status] ?? o.status}</span>
      </div>
      <div className={styles.grid2}>
        <section className={styles.card}>
          <h2>Datos</h2>
          <dl className={styles.dl}>
            <dt>Local</dt><dd>{d.venue ? <Link href={`/admin/establecimientos/${d.venue.id}`}>{d.venue.name}</Link> : "—"}</dd>
            <dt>Empresa</dt><dd>{d.venue?.organization_id ? <Link href={`/admin/empresas/${d.venue.organization_id}`}>{d.venue.organization}</Link> : "Sin empresa"}</dd>
            <dt>Cliente</dt><dd>{d.customer ? <Link href={`/admin/clientes/${d.customer.id}`}>{d.customer.name ?? d.customer.email ?? "Cuenta"}</Link> : "—"}</dd>
            <dt>Canal</dt><dd>{CHANNEL_LABELS[o.channel]}{o.spot_label ? ` · ${o.spot_label}` : ""}</dd>
            {o.scheduled_for && <><dt>Programado</dt><dd>{formatDate(o.scheduled_for)}</dd></>}
            <dt>Creado</dt><dd>{formatDate(o.created_at)}</dd>
            <dt>Noche operativa</dt><dd>{o.business_date}</dd>
            <dt>Total</dt><dd>{formatCrc(o.total_minor)}{o.redeemed_minor > 0 && ` (canje de puntos ${formatCrc(o.redeemed_minor)})`}</dd>
          </dl>
        </section>
        <section className={styles.card}>
          <h2>Pago</h2>
          {!p ? <p className={styles.muted}>Este pedido no tiene pago registrado.</p> : (
            <dl className={styles.dl}>
              <dt>Origen</dt><dd><span className={styles.badge}>{ORIGIN_LABELS[p.origin]}</span> {p.origin === "simulado" && <span className={styles.muted}>proveedor de prueba</span>}</dd>
              <dt>Estado</dt><dd>{PAYMENT_LABELS[p.status] ?? p.status}</dd>
              <dt>Autorizado</dt><dd>{formatCrc(p.authorized_minor)}</dd>
              <dt>Cobrado</dt><dd>{formatCrc(p.captured_minor)}</dd>
              <dt>Reembolsado</dt><dd>{formatCrc(p.refunded_minor)}</dd>
              <dt>Comisión Onza</dt><dd>{p.commission ? `${formatCrc(p.commission.minor - (p.commission.refunded_minor ?? 0))} (${percent(p.commission.bps)})` : "—"}</dd>
            </dl>
          )}
        </section>
      </div>

      <h2>Artículos</h2>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead><tr><th>Producto</th><th className={styles.num}>Precio</th><th className={styles.num}>Cantidad</th><th className={styles.num}>Línea</th></tr></thead>
          <tbody>
            {d.items.map((i) => (
              <tr key={i.product_id}><td><Link href={`/admin/historial?entidad=public.products&id=${i.product_id}`}>{i.name}</Link></td><td className={styles.num}>{formatCrc(i.unit_minor)}</td><td className={styles.num}>{i.quantity}</td><td className={styles.num}>{formatCrc(i.line_minor)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={styles.muted}>Los precios son los que se cobraron en ese momento (copia del menú), no los actuales.</p>

      <h2>Línea de tiempo</h2>
      <ol className={styles.stack}>
        {d.events.map((e, i) => (
          <li key={i}><strong>{formatDate(e.at)}</strong> · {e.type}{e.to ? ` → ${ORDER_STATUS_LABELS[e.to] ?? e.to}` : ""}</li>
        ))}
      </ol>

      {p && p.operations.length > 0 && (
        <>
          <h2>Operaciones del proveedor de pagos</h2>
          <div className={styles.scroll}>
            <table className={styles.table}>
              <thead><tr><th>Fecha</th><th>Operación</th><th>Estado</th><th className={styles.num}>Monto</th></tr></thead>
              <tbody>{p.operations.map((op, i) => <tr key={i}><td>{formatDate(op.at)}</td><td>{op.type}</td><td>{op.status}</td><td className={styles.num}>{formatCrc(op.amount_minor)}</td></tr>)}</tbody>
            </table>
          </div>
        </>
      )}
      <DeleteOrderButton id={o.id} code={o.public_code} />
      <p className={styles.muted}>Un pedido cobrado no se edita: las correcciones se hacen con cancelación o reembolso desde el local, y quedan en esta línea de tiempo.</p>
    </PlatformShell>
  );
}
