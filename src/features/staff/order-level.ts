/**
 * Nivel del medidor «Vaso» de una comanda (0–100). El 70 % es el objetivo: llegar ahí es llegar al tiempo previsto.
 * Pasado el objetivo el vaso rebasa hasta 100 % en `overflowMin` minutos. El nivel solo significa tiempo o avance.
 */
export type AgeBand = "calm" | "warm" | "late";

export function orderAgeLevel(age: number, sla: number, overflowMin = 4): number {
  if (!(sla > 0) || !(age > 0)) return 0;
  if (age <= sla) return Math.round((age / sla) * 70);
  return Math.round(70 + Math.min(30, ((age - sla) / overflowMin) * 30));
}

/** Franja de atención: atrasada pasado el objetivo, tibia desde la mitad, tranquila antes. */
export function orderAgeBand(age: number, sla: number): AgeBand {
  if (age > sla) return "late";
  if (age >= sla / 2) return "warm";
  return "calm";
}
