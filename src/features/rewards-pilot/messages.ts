import { formatNumber } from "@/lib/format";
import type { ErrorCode, RedeemResult } from "./types";

/** Texto de cada código de error, para mostrarlo en pantalla (nunca un aviso que desaparece). */
export const ERROR_TEXT: Record<ErrorCode, string> = {
  INVALID_INPUT: "Los datos no son válidos.",
  ORDER_NOT_FOUND: "No encontramos ese pedido.",
  REFUND_EXCEEDS_PAID: "La devolución supera lo pagado.",
  REWARD_UNAVAILABLE: "Esa recompensa no está disponible en este bar.",
  INSUFFICIENT_POINTS: "No alcanzan los puntos. Tu saldo no cambió.",
  IDEMPOTENCY_CONFLICT: "Esa clave ya se usó para otro canje.",
  VOUCHER_NOT_FOUND: "No encontramos ese cupón.",
  VOUCHER_WRONG_VENUE: "Este cupón es de otro bar.",
  VOUCHER_EXPIRED: "El cupón venció. Los puntos no se devuelven.",
  VOUCHER_NOT_ACTIVE: "El cupón todavía no se puede usar o ya no está activo.",
};

export const pts = (n: number) => `${formatNumber(n)} ${n === 1 ? "punto" : "puntos"}`;

export function redeemText(r: RedeemResult, label: string): string {
  if (!r.ok) return `${label}: rechazado. ${ERROR_TEXT[r.code]}`;
  return `${label}: aceptado. Cupón ${r.voucher.code} por ${pts(r.pointsSpent)}${r.replayed ? " (repetición: es el mismo cupón, no se cobró dos veces)" : ""}.`;
}
