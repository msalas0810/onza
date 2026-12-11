import { ButtonLink } from "@/components/ui/primitives";
import { notFound } from "next/navigation";
import { requirePlatformPage } from "@/lib/platform/page-guard";
import { PlatformShell } from "@/features/platform/components/platform-shell";
import { DataTable, type Column, type Row } from "@/features/platform/components/data-table";
import { CHANNEL_LABELS, ORDER_STATUS_LABELS, ORDER_STATUS_TONES, type CustomerDetail, type OrderList } from "@/features/platform/admin-types";
import { formatCrc, formatDate } from "@/features/platform/types";
import styles from "@/features/platform/components/platform.module.css";

export const dynamic = "force-dynamic";
const yearAgo = () => new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
const columns: Column[] = [
  { key: "code", label: "Pedido", hrefKey: "href" },
  { key: "created_at", label: "Fecha", type: "date" },
  { key: "venue", label: "Local" },
  { key: "channel", label: "Canal", labels: CHANNEL_LABELS, filter: true },
  { key: "status", label: "Estado", type: "badge", labels: ORDER_STATUS_LABELS, tones: ORDER_STATUS_TONES, filter: true },
  { key: "total_minor", label: "Total", type: "money" },
];

/** Ficha de un cliente: cuenta, perfil, compras, puntos de juego y membresías laborales (si las tuviera, serían otra cuenta: R1). */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { db, email } = await requirePlatformPage(`/admin/clientes/${id}`);
  const [c, o] = await Promise.all([
    db.rpc("platform_customer_get", { p_id: id }),
    db.rpc("platform_orders_list", { input: { customerId: id, from: yearAgo(), limit: 200 } }),
  ]);
  if (c.error?.message.includes("NOT_FOUND")) notFound();
  if (c.error) throw new Error(c.error.message);
  const d = c.data as unknown as CustomerDetail;
  if (o.error) throw new Error(o.error.message);
  const orders = o.data as unknown as OrderList;
  const rows: Row[] = (orders?.items ?? []).map((x) => ({ ...x, code: `#${x.code}`, href: `/admin/pedidos/${x.id}` }));
  return (
    <PlatformShell active="clientes" email={email} trail={[{ label: d.profile?.full_name ?? d.account.email ?? "Cuenta" }]}>
      <h1 className="title-dot">{d.profile?.full_name ?? d.account.email ?? "Cuenta"}</h1>
      <div className={styles.grid2}>
        <section className={styles.card}>
          <h2>Cuenta</h2>
          <dl className={styles.dl}>
            <dt>Correo</dt><dd>{d.account.email ?? "—"} {d.account.verified ? "" : <span className={styles.badge} data-tone="warn">sin verificar</span>}</dd>
            <dt>Usuario</dt><dd>{d.profile?.username ?? "—"}</dd>
            <dt>Teléfono</dt><dd>{d.profile?.phone_masked ?? "—"}</dd>
            <dt>XP</dt><dd>{d.xp ?? 0}</dd>
            <dt>Monedas</dt><dd>{d.coins ?? 0}</dd>
          </dl>
          {d.memberships.length > 0 && <p className={styles.muted}>Membresías laborales: {d.memberships.map((m) => `${m.organization} (${m.role}, ${m.status})`).join(" · ")}</p>}
        </section>
        <section className={styles.card}>
          <h2>Compras</h2>
          <dl className={styles.dl}>
            <dt>Pedidos</dt><dd>{d.orders.count} ({d.orders.delivered} entregados)</dd>
            <dt>Gastado (entregados)</dt><dd>{formatCrc(d.orders.total_minor)}</dd>
            <dt>Primero</dt><dd>{formatDate(d.orders.first_at)}</dd>
            <dt>Último</dt><dd>{formatDate(d.orders.last_at)}</dd>
            <dt>Locales</dt><dd>{d.venues.map((v) => `${v.venue} (${v.orders})`).join(", ") || "—"}</dd>
          </dl>
          <ButtonLink variant="secondary" size="sm" href={`/admin/pedidos?cliente=${id}`}>Ver en Pedidos</ButtonLink>
        </section>
      </div>
      <h2>Pedidos del último año</h2>
      <DataTable id="cp" columns={columns} rows={rows} exportName={`pedidos-cliente`} empty="Esta cuenta no tiene pedidos." />
    </PlatformShell>
  );
}
