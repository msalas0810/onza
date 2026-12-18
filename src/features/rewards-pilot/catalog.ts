import type { PilotConfig, PilotVenue, Reward } from "./types";

/**
 * Catálogo del piloto con datos FICTICIOS: nombres, costos y bares inventados para probar la economía. No son precios ni acuerdos de
 * ningún local real. Todas las recompensas son comida, experiencias o bebidas sin alcohol (invariante `alcohol: false`).
 */
const reward = (r: Omit<Reward, "alcohol" | "active" | "venueIds"> & { venueIds?: readonly string[] }): Reward => ({
  alcohol: false,
  active: true,
  venueIds: r.venueIds ?? null,
  ...r,
});

export const PILOT_VENUES: readonly PilotVenue[] = [
  { id: "v-norte", name: "Bar Norte (ficticio)", avgTicketMinor: 850_000 },
  { id: "v-centro", name: "Taberna Centro (ficticia)", avgTicketMinor: 1_100_000 },
  { id: "v-sur", name: "Terraza Sur (ficticia)", avgTicketMinor: 700_000 },
];

export const PILOT_REWARDS: readonly Reward[] = [
  reward({ id: "r-papas", category: "food", name: "Porción de papas", description: "Porción mediana de papas para tu mesa.", pointsCost: 1_800, costRatio: 0.28, voucherValidDays: 30, returnOnly: false }),
  reward({ id: "r-nachos", category: "food", name: "Tabla de nachos", description: "Nachos para compartir entre dos o tres.", pointsCost: 3_500, costRatio: 0.32, voucherValidDays: 30, returnOnly: false }),
  reward({ id: "r-postre", category: "food", name: "Postre de regreso", description: "Postre del día, para tu próxima visita. Vale 14 días.", pointsCost: 2_200, costRatio: 0.3, voucherValidDays: 14, returnOnly: true }),
  reward({ id: "r-limonada", category: "drink_na", name: "Limonada de la casa", description: "Limonada con hierbabuena, sin alcohol.", pointsCost: 1_500, costRatio: 0.2, voucherValidDays: 30, returnOnly: false }),
  reward({ id: "r-mocktail", category: "drink_na", name: "Mocktail de temporada", description: "Bebida de autor sin alcohol.", pointsCost: 2_800, costRatio: 0.25, voucherValidDays: 30, returnOnly: false }),
  reward({ id: "r-segunda", category: "drink_na", name: "Segunda ronda sin alcohol", description: "Una bebida sin alcohol gratis en tu próxima visita. Vale 7 días.", pointsCost: 2_000, costRatio: 0.22, voucherValidDays: 7, returnOnly: true }),
  reward({ id: "r-mesa", category: "experience", name: "Mesa reservada un viernes", description: "Tu mesa guardada hasta las 8 p. m. Vale 21 días.", pointsCost: 4_000, costRatio: 0.1, voucherValidDays: 21, returnOnly: true }),
  reward({ id: "r-trivia", category: "experience", name: "Cupo en la noche de trivia", description: "Equipo con lugar asegurado.", pointsCost: 3_000, costRatio: 0.1, voucherValidDays: 30, returnOnly: false }),
  reward({ id: "r-taller", category: "experience", name: "Taller de bebidas sin alcohol", description: "Taller guiado de dos horas, solo en Taberna Centro.", pointsCost: 6_000, costRatio: 0.35, voucherValidDays: 45, returnOnly: true, venueIds: ["v-centro"] }),
];

export const CATEGORY_LABEL = { food: "Comida", experience: "Experiencias", drink_na: "Bebidas sin alcohol" } as const;

export const DEFAULT_CONFIG: Omit<PilotConfig, "mode"> = {
  earnPercent: 5,
  returnBonusPercent: 50,
  returnWindowDays: 14,
  bonusFunder: "venue",
  pointsValidDays: 90,
  settlementRatio: 0.35,
  rewards: PILOT_REWARDS,
};

/** Un catálogo válido no tiene alcohol, costos fuera de rango ni recompensas gratis. Se comprueba en pruebas y al cargar el piloto. */
export function catalogProblems(rewards: readonly Reward[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const r of rewards) {
    if (seen.has(r.id)) out.push(`${r.id}: id repetido`);
    seen.add(r.id);
    if ((r.alcohol as boolean) !== false) out.push(`${r.id}: contiene alcohol`);
    if (!Number.isInteger(r.pointsCost) || r.pointsCost <= 0) out.push(`${r.id}: costo en puntos inválido`);
    if (!(r.costRatio > 0 && r.costRatio < 1)) out.push(`${r.id}: costRatio debe estar entre 0 y 1`);
    if (!Number.isInteger(r.voucherValidDays) || r.voucherValidDays < 1) out.push(`${r.id}: vigencia inválida`);
  }
  return out;
}
