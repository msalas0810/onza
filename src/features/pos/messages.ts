/** Mensajes de caja (portal del equipo, voseo). Cada código sale de la base; el texto nunca incluye datos internos. */
export const POS_MESSAGES: Record<string, string> = {
  NOT_FOUND: "No encontramos eso en este local.",
  NOT_AUTHORIZED: "Tu cuenta no tiene permiso para esta acción.",
  SESSION_REQUIRED: "Iniciá sesión de nuevo para seguir.",
  INVALID_INPUT: "Revisá los datos e intentá de nuevo.",
  VENUE_SUSPENDED: "El local está suspendido: la caja queda en solo lectura.",
  ORGANIZATION_SUSPENDED: "La empresa está suspendida: la caja queda en solo lectura.",
  TERMINAL_NOT_REGISTER: "Esa terminal no es una caja.",
  SESSION_ALREADY_OPEN: "Esa caja ya tiene un turno abierto.",
  SESSION_CLOSED: "El turno de caja está cerrado. Abrí uno nuevo para cobrar.",
  SESSION_OPEN: "La terminal tiene un turno abierto. Cerralo primero.",
  INSUFFICIENT_CASH: "No hay tanto efectivo en la gaveta.",
  NOTE_REQUIRED: "La diferencia es grande: escribí una nota para el cierre.",
  APPROVAL_REQUIRED: "Esta acción necesita autorización de gerencia.",
  APPROVAL_INVALID: "El PIN no es correcto.",
  APPROVER_NOT_AUTHORIZED: "Esa persona no puede autorizar esta acción.",
  PIN_LOCKED: "El PIN quedó bloqueado por intentos fallidos. Esperá 15 minutos.",
  PIN_TOO_SIMPLE: "Elegí un PIN menos obvio (no 1234 ni cifras repetidas).",
  SPOT_REQUIRED: "Elegí la mesa.",
  SPOT_OCCUPIED: "Esa mesa ya tiene una cuenta abierta.",
  INVALID_SERVER: "Esa persona no atiende en este local.",
  CHECK_CLOSED: "La cuenta ya está cerrada.",
  CHECK_HAS_PAYMENTS: "La cuenta tiene cobros: anulalos o hacé una devolución.",
  CHECK_NOT_PAID: "Solo se devuelve dinero de una cuenta pagada.",
  PRODUCT_NOT_FOUND: "Ese producto ya no está en el menú.",
  PRODUCT_UNAVAILABLE: "Ese producto está agotado.",
  OUT_OF_STOCK: "No hay unidades suficientes de ese producto.",
  PRICE_CHANGED: "El precio cambió. Revisá el menú actualizado.",
  ALREADY_VOIDED: "Eso ya estaba anulado.",
  WOULD_UNDERPAY_PAID: "La cuenta quedaría con más pagado que su total. Hacé una devolución en su lugar.",
  NOTHING_DUE: "La cuenta no tiene saldo pendiente.",
  METHOD_NOT_AVAILABLE: "Ese medio de pago no está disponible.",
  REFERENCE_REQUIRED: "Anotá la referencia del pago (comprobante SINPE, transferencia o vale).",
  CARD_DATA_FORBIDDEN: "Nunca anotes el número de la tarjeta. Usá el código de autorización o el lote del datáfono.",
  AMOUNT_EXCEEDS_DUE: "El monto supera el saldo pendiente.",
  TENDERED_TOO_LOW: "Lo entregado no alcanza.",
  REFUND_EXCEEDS_PAYMENT: "La devolución supera lo cobrado con ese medio.",
  NAME_TAKEN: "Ya hay una terminal con ese nombre.",
  CONNECTION_ERROR: "Sin conexión con el servicio. Intentá de nuevo.",
  RATE_LIMITED: "Demasiados intentos. Esperá un minuto.",
};

// Los códigos más largos primero: «PRODUCT_NOT_FOUND» no debe leerse como «NOT_FOUND».
const CODES = Object.keys(POS_MESSAGES).sort((a, b) => b.length - a.length);

export function posCode(text: string): string {
  return CODES.find((c) => new RegExp(`(^|[^A-Z_])${c}([^A-Z_]|$)`).test(text)) ?? "UNKNOWN_ERROR";
}
export const posMessage = (code: string) => POS_MESSAGES[code] ?? "No pudimos completar la operación. Intentá de nuevo.";
