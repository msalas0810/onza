import type { z } from "zod";
import type { orderSchema } from "./schemas";
export type Order = z.infer<typeof orderSchema>;
export const statusLabels: Record<Order["status"], string> = {
  pending_authorization: "Confirmando pedido",
  queued: "Recibido · esperando al local",
  preparing: "Preparando",
  ready: "Listo para retirar",
  delivered: "Entregado",
  canceled: "Cancelado",
  expired: "Pedido vencido",
  uncollected: "No recogido",
};
/** Un pedido que se entrega en el lugar no «se retira»: lo lleva el equipo. */
export const orderStatusLabel = (
  order: Pick<Order, "status" | "fulfillment">,
) =>
  order.status === "ready" && order.fulfillment === "location"
    ? "Listo · te lo llevamos"
    : statusLabels[order.status];
export const paymentLabels: Record<string, string> = {
  authorizing: "Confirmando pedido",
  authorized: "Pago pendiente en el local",
  capture_pending: "Registrando el pago",
  captured: "Pago registrado",
  void_pending: "Anulando el pago pendiente",
  voided: "Sin pago",
  failed: "Pago rechazado",
  unknown: "Resultado sin confirmar",
  refunded: "Devolución registrada",
  refund_pending: "Devolución en proceso",
};
