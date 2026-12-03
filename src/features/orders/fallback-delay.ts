/** Cada cuánto volver a consultar sin canal en vivo: cuatro intentos seguidos y después un ritmo más espaciado, sin rendirse. */
export function fallbackDelay(attempt: number): number {
  return attempt < 4 ? 15_000 : 30_000;
}
