import { formatNumber } from "@/lib/format";
import { requirePlatformPage } from "@/lib/platform/page-guard";
import { PlatformShell } from "@/features/platform/components/platform-shell";
import type { Column, Row } from "@/features/platform/components/data-table";
import { OrdersTable } from "@/features/platform/components/orders-table";
import { CHANNEL_LABELS, ORDER_STATUS_LABELS, ORDER_STATUS_TONES, ORIGIN_LABELS, day, type OrderList } from "@/features/platform/admin-types";
import { PAYMENT_LABELS } from "@/features/platform/billing-types";
import { formatCrc } from "@/features/platform/types";
import { Notice, Button, ButtonLink, TextField } from "@/components/ui/primitives";
import styles from "@/features/platform/components/platform.module.css";

export const dynamic = "force-dynamic";
type Search = { desde?: string; hasta?: string; estado?: string; canal?: string; empresa?: string; local?: string; cliente?: string; codigo?: string };
const UUID = /^[0-9a-f-]{36}$/;

const columns: Column[] = [
  { key: "code", label: "Pedido", hrefKey: "href" },
  { key: "created_at", label: "Fecha", type: "date" },
  { key: "venue", label: "Local", subKey: "organization" },
  { key: "channel", label: "Canal", type: "badge", labels: CHANNEL_LABELS, filter: true },
  { key: "status", label: "Estado", type: "badge", labels: ORDER_STATUS_LABELS, tones: ORDER_STATUS_TONES, filter: true },
  { key: "payment_status", label: "Pago", labels: PAYMENT_LABELS, filter: true },
  { key: "origin", label: "Origen", type: "badge", labels: ORIGIN_LABELS, filter: true },
  { key: "total_minor", label: "Total", type: "money" },
  { key: "refunded_minor", label: "Reembolsado", type: "money" },
];

/** Vista global de pedidos: todos los locales, con filtros en el servidor (periodo, empresa, local, cliente) y en la tabla. */
export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { db, email } = await requirePlatformPage("/admin/pedidos");
  const input = {
    from: day(sp.desde), to: day(sp.hasta), status: sp.estado ?? "", channel: sp.canal ?? "", q: (sp.codigo ?? "").slice(0, 40), limit: 500,
    organizationId: sp.empresa && UUID.test(sp.empresa) ? sp.empresa : "", venueId: sp.local && UUID.test(sp.local) ? sp.local : "",
    customerId: sp.cliente && UUID.test(sp.cliente) ? sp.cliente : "",
  };
  const { data, error } = await db.rpc("platform_orders_list", { input });
  if (error) throw new Error(error.message);
  const list = data as unknown as OrderList;
  const rows: Row[] = list.items.map((o) => ({ ...o, href: `/admin/pedidos/${o.id}`, code: `#${o.code}`, raw_code: o.code }));
  const scoped = Boolean(input.organizationId || input.venueId || input.customerId);
  return (
    <PlatformShell active="pedidos" email={email}>
      <div className={styles.head}><h1 className="title-dot">Pedidos</h1></div>
      <form className={styles.filters} method="get">
        <TextField label="Desde" type="date" name="desde" defaultValue={day(sp.desde) || list.from} />
        <TextField label="Hasta" type="date" name="hasta" defaultValue={day(sp.hasta) || list.to} />
        <TextField label="Código" name="codigo" defaultValue={sp.codigo ?? ""} maxLength={40} />
        {input.organizationId && <input type="hidden" name="empresa" value={input.organizationId} />}
        {input.venueId && <input type="hidden" name="local" value={input.venueId} />}
        {input.customerId && <input type="hidden" name="cliente" value={input.customerId} />}
        <Button variant="secondary" type="submit">Aplicar</Button>
        {scoped && <ButtonLink variant="quiet" href="/admin/pedidos">Quitar el filtro de empresa, local o cliente</ButtonLink>}
      </form>
      <div className={styles.kpis}>
        <div className={styles.kpi}><strong>{formatNumber(list.total)}</strong><span>Pedidos del periodo {list.from} a {list.to}</span></div>
        <div className={styles.kpi}><strong>{formatCrc(list.sum_total_minor)}</strong><span>Suma de totales (todos los estados)</span></div>
      </div>
      {list.total > list.items.length && <Notice tone="warning" title="Lista recortada">Se muestran los {list.items.length} pedidos más recientes de {list.total}. Acote el periodo para ver el resto.</Notice>}
      <p className={styles.muted}>Mientras los pagos reales estén desactivados, todos los cobros son simulados (proveedor de prueba). Cancelaciones y reembolsos se hacen desde el panel del local. «Eliminar» borra el pedido por completo, con segundo factor, y queda en la auditoría.</p>
      <OrdersTable columns={columns} rows={rows} />
    </PlatformShell>
  );
}
