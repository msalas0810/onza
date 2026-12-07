"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { browserDb } from "@/lib/supabase/browser";
import { Button, TextField } from "@/components/ui/primitives";
import { errorMessage } from "@/lib/errors";
import { PRIVACY_VERSION, TERMS_VERSION } from "@/lib/legal";
import {
  type OnboardingDraft,
  ONBOARDING_STEPS,
  draftStep,
  isValidUsername,
  normalizeUsername,
} from "../onboarding-draft";

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const STEP_TITLES = ["Tu nombre", "Tu @usuario", "Edad y condiciones"] as const;

type Availability = "idle" | "checking" | "available" | "taken" | "invalid" | "unknown";

/**
 * Alta en tres pasos: nombre y apellido → @usuario (con disponibilidad en vivo) → fecha de nacimiento y condiciones.
 * Cada «Continuar» guarda un borrador en la propia cuenta (user_metadata.onboarding_draft): si la persona cierra el navegador,
 * cambia de teléfono o vuelve desde el enlace del correo, retoma en el paso donde quedó. La base vuelve a validar todo al final
 * (18+, @usuario único, términos) y es la única que crea el perfil.
 */
export function OnboardingForm({ next, draft }: { next: string; draft: OnboardingDraft }) {
  const router = useRouter();
  const year = new Date().getFullYear();
  const [f, setF] = useState({
    firstName: draft.firstName ?? "",
    lastName: draft.lastName ?? "",
    username: draft.username ?? "",
    day: draft.day ?? "",
    month: draft.month ?? "",
    year: draft.year ?? "",
    accepted: false,
    news: false,
    offers: false,
  });
  const [step, setStep] = useState(draftStep(draft));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [remote, setRemote] = useState<{ name: string; result: Availability } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  const set = (k: keyof typeof f, v: string | boolean) => setF((s) => ({ ...s, [k]: v }));

  // Al cambiar de paso el foco va al título del paso: lector de pantalla y teclado saben dónde están.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    heading.current?.focus();
  }, [step]);

  // Disponibilidad del @usuario mientras se escribe (con pausa). Solo informa: la base decide al guardar.
  const typed = normalizeUsername(f.username);
  const availability: Availability = !typed
    ? "idle"
    : !isValidUsername(typed)
      ? "invalid"
      : remote?.name === typed
        ? remote.result
        : "checking";
  useEffect(() => {
    if (step !== 1 || !isValidUsername(typed)) return;
    let alive = true;
    const timer = setTimeout(async () => {
      const { data, error } = await browserDb().rpc("username_available", { p_username: typed });
      if (!alive) return;
      const result: Availability = error ? "unknown" : data === "AVAILABLE" ? "available" : data === "TAKEN" ? "taken" : data === "INVALID" ? "invalid" : "unknown";
      setRemote({ name: typed, result });
    }, 350);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [typed, step]);

  /** Guarda el avance en la cuenta. Si falla no frena: el paso siguiente sigue y se vuelve a intentar al próximo. */
  async function saveDraft(nextStep: number) {
    const value: OnboardingDraft = {
      step: nextStep,
      firstName: f.firstName.trim(),
      lastName: f.lastName.trim(),
      username: normalizeUsername(f.username),
      day: f.day,
      month: f.month,
      year: f.year,
    };
    await browserDb()
      .auth.updateUser({ data: { onboarding_draft: value } })
      .then(
        () => undefined,
        () => undefined,
      );
  }

  function validate(current: number) {
    const e: Record<string, string> = {};
    if (current === 0) {
      if (!f.firstName.trim()) e.firstName = "Ingresá tu nombre.";
      if (!f.lastName.trim()) e.lastName = "Ingresá tu apellido.";
    }
    if (current === 1) {
      if (!isValidUsername(normalizeUsername(f.username))) e.username = "Usá de 3 a 20 letras, números, punto o guion bajo.";
      else if (availability === "taken") e.username = "Ese @usuario ya existe. Elegí otro.";
    }
    if (current === 2) {
      if (!f.day || !f.month || !f.year) e.birth = "Ingresá tu fecha de nacimiento.";
      if (!f.accepted) e.accepted = "Necesitás aceptar para continuar.";
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function advance(event: React.FormEvent) {
    event.preventDefault();
    if (!validate(step)) return;
    if (step < ONBOARDING_STEPS - 1) {
      setBusy(true);
      await saveDraft(step + 1);
      setBusy(false);
      setStep(step + 1);
      return;
    }
    await finish();
  }

  async function finish() {
    setBusy(true);
    const birthDate = `${f.year}-${f.month.padStart(2, "0")}-${f.day.padStart(2, "0")}`;
    try {
      const { error } = await browserDb().rpc("complete_onboarding", {
        input: {
          firstName: f.firstName.trim(),
          lastName: f.lastName.trim(),
          username: normalizeUsername(f.username),
          birthDate,
          termsVersion: TERMS_VERSION,
          privacyVersion: PRIVACY_VERSION,
          accepted: "true",
          news: String(f.news),
          offers: String(f.offers),
        },
      });
      if (error) throw new Error(error.message);
      // El borrador ya no hace falta. Si no se puede borrar, no importa: con perfil completo nunca se vuelve a leer.
      await browserDb()
        .auth.updateUser({ data: { onboarding_draft: null } })
        .then(
          () => undefined,
          () => undefined,
        );
      router.replace(next);
      router.refresh();
    } catch (failure) {
      const message = errorMessage(failure);
      const text = failure instanceof Error ? failure.message : "";
      if (/USERNAME/.test(text)) {
        setStep(1);
        setErrors({ username: message });
      } else if (/NAME/.test(text)) {
        setStep(0);
        setErrors({ firstName: message });
      } else if (/BIRTH|UNDERAGE/.test(text)) setErrors({ birth: message });
      else setErrors({ form: message });
      setBusy(false);
    }
  }

  return (
    <form className="stack onboarding" onSubmit={advance} noValidate>
      <div className="onboarding-progress" aria-hidden="true">
        {STEP_TITLES.map((title, i) => (
          <span key={title} data-state={i < step ? "done" : i === step ? "current" : "todo"} />
        ))}
      </div>
      <div>
        <p className="eyebrow">
          Paso {step + 1} de {ONBOARDING_STEPS}
        </p>
        <h2 className="t-heading" tabIndex={-1} ref={heading}>
          {STEP_TITLES[step]}
        </h2>
      </div>

      {step === 0 && (
        <>
          <TextField
            label="Nombre"
            autoComplete="given-name"
            maxLength={60}
            value={f.firstName}
            error={errors.firstName}
            onChange={(e) => set("firstName", e.target.value)}
          />
          <TextField
            label="Apellido"
            autoComplete="family-name"
            maxLength={60}
            value={f.lastName}
            error={errors.lastName}
            onChange={(e) => set("lastName", e.target.value)}
          />
          <p className="hint">Lo ve solo el local cuando retirás un pedido a tu nombre.</p>
        </>
      )}

      {step === 1 && (
        <>
          <TextField
            label="@usuario"
            autoCapitalize="none"
            autoComplete="username"
            spellCheck={false}
            maxLength={21}
            value={f.username}
            error={errors.username}
            hint="Con tu @usuario también podés entrar. De 3 a 20 letras, números, punto o guion bajo."
            aria-describedby="username-status"
            onChange={(e) => set("username", e.target.value)}
          />
          <p id="username-status" className="username-status" role="status" data-state={availability}>
            {availability === "checking" && "Buscando…"}
            {availability === "available" && (
              <>
                <Check size={16} aria-hidden="true" /> @{normalizeUsername(f.username)} está libre
              </>
            )}
            {availability === "taken" && "Ese @usuario ya existe. Probá con otro."}
            {availability === "invalid" && "Solo letras, números, punto o guion bajo (3 a 20)."}
            {availability === "unknown" && "No pudimos comprobarlo ahora; lo revisamos al guardar."}
          </p>
        </>
      )}

      {step === 2 && (
        <>
          <div className="field" role="group" aria-labelledby="dob-label">
            <span id="dob-label">Fecha de nacimiento</span>
            <div className="dob-row">
              <select aria-label="Día" value={f.day} onChange={(e) => set("day", e.target.value)}>
                <option value="">Día</option>
                {Array.from({ length: 31 }, (_, i) => (
                  <option key={i + 1} value={String(i + 1)}>
                    {i + 1}
                  </option>
                ))}
              </select>
              <select aria-label="Mes" value={f.month} onChange={(e) => set("month", e.target.value)}>
                <option value="">Mes</option>
                {MONTHS.map((m, i) => (
                  <option key={m} value={String(i + 1)}>
                    {m}
                  </option>
                ))}
              </select>
              <select aria-label="Año" value={f.year} onChange={(e) => set("year", e.target.value)}>
                <option value="">Año</option>
                {Array.from({ length: 90 }, (_, i) => (
                  <option key={year - i} value={String(year - i)}>
                    {year - i}
                  </option>
                ))}
              </select>
            </div>
            <span className="hint">Onza es solo para mayores de 18 años.</span>
            {errors.birth && (
              <span role="alert" className="error">
                {errors.birth}
              </span>
            )}
          </div>
          <label className="checkbox">
            <input type="checkbox" checked={f.accepted} onChange={(e) => set("accepted", e.target.checked)} />
            <span>
              Tengo 18 años o más y acepto las <Link href="/policies">condiciones y la política de privacidad</Link> (borrador).
            </span>
          </label>
          {errors.accepted && (
            <span role="alert" className="error">
              {errors.accepted}
            </span>
          )}
          <label className="checkbox">
            <input type="checkbox" checked={f.news} onChange={(e) => set("news", e.target.checked)} />
            <span>Quiero recibir novedades de Onza (opcional)</span>
          </label>
          <label className="checkbox">
            <input type="checkbox" checked={f.offers} onChange={(e) => set("offers", e.target.checked)} />
            <span>Quiero recibir ofertas de mis bares favoritos (opcional)</span>
          </label>
        </>
      )}

      {errors.form && (
        <p className="notice error" role="alert">
          {errors.form}
        </p>
      )}
      <Button type="submit" loading={busy}>
        {step < ONBOARDING_STEPS - 1 ? "Continuar" : "Terminar"}
      </Button>
      {step > 0 && (
        <Button type="button" variant="quiet" disabled={busy} onClick={() => setStep(step - 1)}>
          Volver
        </Button>
      )}
    </form>
  );
}
