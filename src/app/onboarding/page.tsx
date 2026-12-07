import { OnboardingForm } from "@/features/account/components/onboarding-form";
import { safeNext } from "@/lib/access-policy";
import { requestUser } from "@/lib/supabase/request-user";
import { readDraft } from "@/features/account/onboarding-draft";

export const dynamic = "force-dynamic";

const SECTION: Record<string, string> = {
  "/amigos": "Amigos",
  "/actividad": "Actividad",
  "/juego": "el juego",
  "/tienda": "la tienda",
  "/avatar": "tu avatar",
  "/ranking": "el ranking",
  "/historias": "las historias",
  "/cuenta": "tu cuenta",
  "/checkout": "tu pedido",
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const destination = safeNext(next);
  const { user } = await requestUser();
  const section = SECTION[destination.split("?")[0]];
  const draft = readDraft(user?.user_metadata, user?.email);
  return (
    <div className="page narrow">
      <div className="page-head">
        <p className="eyebrow">{draft.step ? "Seguís donde quedaste" : "Una sola vez"}</p>
        <h1 className="t-title">Completá tu perfil</h1>
        <p className="muted">
          Tres pasos cortos. Ya tenés la sesión iniciada: al terminar volvés {section ? `a ${section}` : "a donde estabas"}.
        </p>
      </div>
      <OnboardingForm next={destination} draft={draft} />
    </div>
  );
}
