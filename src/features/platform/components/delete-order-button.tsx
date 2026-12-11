"use client";
import { useRouter } from "next/navigation";
import { ConfirmAction } from "./common";
import { useOrderDelete } from "./orders-table";

/** Eliminar desde la ficha del pedido; al terminar vuelve a la lista. */
export function DeleteOrderButton({ id, code }: { id: string; code: string }) {
  const remove = useOrderDelete();
  const router = useRouter();
  return (
    <ConfirmAction label="Eliminar pedido" title={`Eliminar el pedido #${code}`} danger requireText={code}
      description={`Se borra el pedido y todo lo suyo (artículos, línea de tiempo, pago simulado, ticket y puntos). No se puede deshacer. Escriba ${code} para confirmar.`}
      onConfirm={async () => {
        const error = await remove([{ id, code }]);
        if (!error) router.replace("/admin/pedidos");
        return error;
      }} />
  );
}
