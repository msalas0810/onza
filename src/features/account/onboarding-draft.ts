import { suggestUsername } from "./username";

/** Avance del alta guardado en la cuenta (user_metadata.onboarding_draft). Nunca contiene la aceptación de condiciones. */
export type OnboardingDraft = {
  step?: number;
  firstName?: string;
  lastName?: string;
  username?: string;
  day?: string;
  month?: string;
  year?: string;
};
export const ONBOARDING_STEPS = 3;

const text = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : undefined);

export const normalizeUsername = (value: string) => value.trim().replace(/^@/, "").toLowerCase();
export const isValidUsername = (value: string) => /^[a-z0-9_.]{3,20}$/.test(value);

/** Divide un nombre de Google («Ana María Rojas Mora») en nombre y apellido: el primero es el nombre, el resto el apellido. */
export function splitName(full: string) {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return { firstName: parts[0] ?? "", lastName: "" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

/**
 * Lee el borrador de la cuenta sin confiar en su forma (lo escribe el propio navegador) y completa lo que falta con lo que ya se
 * sabe de la cuenta: nombre de Google y un @usuario sugerido.
 */
export function readDraft(metadata: Record<string, unknown> | null | undefined, email: string | null | undefined): OnboardingDraft {
  const raw = (metadata?.onboarding_draft ?? {}) as Record<string, unknown>;
  const fullName = text(metadata?.full_name, 120) ?? text(metadata?.name, 120) ?? "";
  const fromName = splitName(fullName);
  const step = typeof raw.step === "number" && Number.isInteger(raw.step) ? Math.min(Math.max(raw.step, 0), ONBOARDING_STEPS - 1) : 0;
  return {
    step,
    firstName: text(raw.firstName, 60) ?? fromName.firstName,
    lastName: text(raw.lastName, 60) ?? fromName.lastName,
    username: text(raw.username, 20) ?? suggestUsername(fullName, email),
    day: text(raw.day, 2) ?? "",
    month: text(raw.month, 2) ?? "",
    year: text(raw.year, 4) ?? "",
  };
}

/** Paso donde retomar: el guardado, pero nunca uno posterior a un dato que falta. */
export function draftStep(draft: OnboardingDraft) {
  if (!draft.firstName?.trim() || !draft.lastName?.trim()) return 0;
  if (!isValidUsername(normalizeUsername(draft.username ?? ""))) return Math.min(draft.step ?? 0, 1);
  return draft.step ?? 0;
}
