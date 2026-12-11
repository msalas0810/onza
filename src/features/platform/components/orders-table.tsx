"use client";
import { useRouter } from "next/navigation";
import { ButtonLink } from "@/components/ui/primitives";
import { ConfirmAction } from "./common";
import { DataTable, type Column, type Row } from "./data-table";
import { usePlatformApi } from "./platform-api";

/** Borra pedidos de forma total (artículos, eventos, pago simulado, ticket y puntos). Pide escribir el código y el segundo factor. */
export function useOrderDelete() {
  const api = usePlatformApi();
  const router = useRouter();
  return async (orders: { id: string; code: string }[]): Promise<string | null> => {
    for (const o of orders) {
      const r = await api.command({ command: "order_delete", id: o.id, confirmCode: o.code });
      if (!r.ok) {
        router.refresh();
        return `#${o.code}: ${r.message}`;
      }
    }
    router.refresh();
    return null;
  };
}

const DESCRIPTION = "Se borra el pedido y todo lo suyo: artículos, línea de tiempo, pago simulado, ticket de retiro y puntos ganados. No se puede deshacer. Un pedido con cobro real no se borra.";

export function OrdersTable({ columns, rows }: { columns: Column[]; rows: Row[] }) {
  const remove = useOrderDelete();
  return (
    <DataTable id="p" columns={columns} rows={rows} exportName="pedidos" empty="No hay pedidos con esos filtros." selectable
      rowActions={(r) => (
        <>
          <ButtonLink variant="secondary" size="sm" href={String(r.href)}>Ver</ButtonLink>
          <ConfirmAction label="Eliminar" title={`Eliminar el pedido ${r.code}`} danger requireText={String(r.raw_code)} description={`${DESCRIPTION} Escriba ${r.raw_code} para confirmar.`}
            onConfirm={() => remove([{ id: String(r.id), code: String(r.raw_code) }])} />
        </>
      )}
      bulk={(selected, clear) => (
        <ConfirmAction label={`Eliminar ${selected.length} pedido${selected.length === 1 ? "" : "s"}`} title={`Eliminar ${selected.length} pedido${selected.length === 1 ? "" : "s"}`} danger requireText="ELIMINAR" description={DESCRIPTION}
          onConfirm={async () => {
            const error = await remove(selected.map((r) => ({ id: String(r.id), code: String(r.raw_code) })));
            if (!error) clear();
            return error;
          }} />
      )} />
  );
}
