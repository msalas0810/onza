import { OnboardingForm } from "@/features/account/components/onboarding-form";
import { safeNext } from "@/lib/access-policy";
import { requestUser } from "@/lib/supabase/request-user";
import { suggestUsername } from "@/features/account/username";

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
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const destination = safeNext(next);
  const { user } = await requestUser();
  const meta = user?.user_metadata as { full_name?: string; name?: string } | undefined;
  const name = meta?.full_name ?? meta?.name ?? "";
  const section = SECTION[destination.split("?")[0]];
  return (
    <div className="page narrow">
      <div className="page-head">
        <p className="eyebrow">Una sola vez</p>
        <h1 className="t-title">Completá tu perfil</h1>
        <p className="muted">
          {section ? `Para entrar a ${section} necesitamos tu @usuario y tu fecha de nacimiento (solo mayores de 18). ` : ""}
          Ya tenés la sesión iniciada: al terminar volvés {section ? `a ${section}` : "a donde estabas"}.
        </p>
      </div>
      <OnboardingForm
        next={destination}
        defaultName={name}
        defaultUsername={suggestUsername(name, user?.email)}
        defaultPhone={user?.phone ? `+${user.phone.replace(/^\+/, "")}` : ""}
      />
    </div>
  );
}
