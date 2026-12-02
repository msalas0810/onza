import Link from "next/link";
import { ThemeControl } from "@/components/ui/theme-control";
import {
  LogoutButton,
  PreferenceToggles,
} from "@/features/account/components/account-actions";
import { currentAccount } from "@/lib/account";
import { AvatarEditor } from "@/features/account/components/avatar-editor";
import { ProfileEditor } from "@/features/account/components/profile-editor";
import { getLoyaltyAccount } from "@/features/loyalty/server/loyalty-service";

type Balance = { venueId: string; venueName: string; points: number };
function balancesOf(value: unknown): Balance[] {
  const list = (value as { balances?: unknown } | null)?.balances;
  return Array.isArray(list) ? (list as Balance[]).filter((b) => typeof b.points === "number" && b.points > 0) : [];
}

export const dynamic = "force-dynamic";
export default async function Page() {
  const { profile, email } = await currentAccount();
  const balances = balancesOf(await getLoyaltyAccount().catch(() => null));
  return (
    <div className="page narrow">
      <div className="page-head">
        <h1>Cuenta</h1>
      </div>
      {profile && (
        <section className="identity" aria-label="Tu perfil">
          <AvatarEditor
            name={profile.full_name}
            path={profile.avatar_path ?? null}
          />
          <div className="grow">
            <strong className="identity-name">{profile.full_name}</strong>
            <div className="muted t-label">@{profile.username}</div>
          </div>
          <ProfileEditor
            fullName={profile.full_name}
            username={profile.username}
            favoriteDrink={profile.favorite_drink ?? null}
            email={email ?? null}
          />
        </section>
      )}
      <div className="stack loose">
        <section className="stack tight" aria-label="Tus puntos">
          <h2>Tus puntos</h2>
          {balances.length ? (
            <dl className="facts-list">
              {balances.map((b) => (
                <div key={b.venueId}>
                  <dt>{b.venueName}</dt>
                  <dd>{b.points.toLocaleString("es-CR")} puntos</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="hint">Acumulás puntos con cada compra cobrada en los locales con programa de puntos.</p>
          )}
        </section>
        {!profile && (
          <section className="stack tight">
            <h2>Datos de la cuenta</h2>
            <dl className="facts-list">
              <div>
                <dt>Correo</dt>
                <dd>{email ?? "—"}</dd>
              </div>
            </dl>
            <Link className="link-button" href="/onboarding?next=%2Fcuenta">
              Completar perfil para amigos y juego (opcional)
            </Link>
          </section>
        )}
        {profile && (
          <section className="stack tight">
            <h2>Datos de la cuenta</h2>
            <dl className="facts-list">
              <div>
                <dt>Correo</dt>
                <dd>{email ?? "—"}</dd>
              </div>
              <div>
                <dt>Teléfono</dt>
                <dd>{profile.phone_e164} · privado</dd>
              </div>
            </dl>
            <p className="hint">
              El correo es tu acceso. Teléfono y fecha de nacimiento quedan en
              tu perfil privado; el local no los ve.
            </p>
          </section>
        )}
        <section className="stack tight" aria-label="ONZA Social">
          <h2>ONZA Social (extra)</h2>
          <p className="hint">
            Amigos, tu contador de drinks, historias y rankings. Es un extra aparte de tus pedidos:
            por ahora funciona con datos de ejemplo y no cambia tus pedidos ni tus puntos.
          </p>
          <Link className="link-button" href="/preview/social">
            Abrir ONZA Social
          </Link>
        </section>
        <section className="stack tight">
          <h2>Apariencia</h2>
          <ThemeControl />
        </section>
        {profile && (
          <section className="stack tight">
            <h2>Avisos</h2>
            <PreferenceToggles
              news={profile.news_opt_in}
              offers={profile.offers_opt_in}
            />
          </section>
        )}
        <section className="stack tight">
          <h2>Privacidad</h2>
          <Link className="link-button" href="/policies">
            Condiciones y política de privacidad (borrador)
          </Link>
          {profile && (
            <p className="hint">
              Aceptadas el{" "}
              {new Date(profile.terms_accepted_at).toLocaleDateString("es-CR")}{" "}
              · versión {profile.terms_version}
            </p>
          )}
        </section>
        {email && (
          <Link className="link-button" href="/restablecer">
            Cambiar contraseña
          </Link>
        )}
        <LogoutButton />
        <LogoutButton
          everywhere
          label="Cerrar sesión en todos mis dispositivos"
        />
      </div>
    </div>
  );
}
