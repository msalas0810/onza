/**
 * ¿Los pagos de este entorno son de demostración? Sí, salvo que haya un proveedor real habilitado explícitamente (hoy nunca: falta
 * el acuerdo con BAC, ver docs/pagos-bac.md). La pantalla lo dice siempre que sea así: nadie tiene que suponer que se cobró.
 */
export function demoPayments(env: Record<string, string | undefined> = process.env) {
  return env.PAYMENT_PROVIDER === "mock" || env.REAL_PAYMENTS_ENABLED !== "true";
}

/**
 * Aviso de cobro que ve la persona. Un cobro simulado SIEMPRE se dice simulado, en la demo y en el perfil comercial; solo cambia
 * el tono: la demo habla de «Demostración», el perfil comercial de «Cobro simulado» (el pedido es real, el cobro no existe).
 * Con un proveedor real habilitado (hoy imposible) el aviso de simulación desaparece.
 */
export function paymentNotice(env: Record<string, string | undefined> = process.env) {
  if (!demoPayments(env)) return "Pagás en el local. No pedimos tarjeta.";
  return env.DEMO_MODE === "true"
    ? "Demostración: Onza no cobra nada. Pagás en el local con tus medios; no pedimos tarjeta."
    : "Cobro simulado: Onza no cobra en línea. Pagás en el local con tus medios; no pedimos tarjeta.";
}

/** Versión corta para el detalle del pedido (sin el imperativo del checkout). */
export function paymentNoticeShort(env: Record<string, string | undefined> = process.env) {
  if (!demoPayments(env)) return "";
  return env.DEMO_MODE === "true" ? "Demostración: Onza no cobra nada." : "Cobro simulado: Onza no cobra en línea.";
}
