/**
 * ¿Los pagos de este entorno son de demostración? Sí, salvo que haya un proveedor real habilitado explícitamente (hoy nunca: falta
 * el acuerdo con BAC, ver docs/pagos-bac.md). La pantalla lo dice siempre que sea así: nadie tiene que suponer que se cobró.
 */
export function demoPayments(env: Record<string, string | undefined> = process.env) {
  return env.PAYMENT_PROVIDER === "mock" || env.REAL_PAYMENTS_ENABLED !== "true";
}
