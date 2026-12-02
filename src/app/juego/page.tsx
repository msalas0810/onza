import Link from "next/link";
import { Award, Map, Palette, ShoppingBag, Sparkles, Trophy, Users } from "lucide-react";
import { ErrorState } from "@/components/ui/primitives";
import { errorMessage } from "@/lib/errors";
import { getAvatarMe, getWallet } from "@/features/game/server/game-service";
import { getLoyaltyAccount } from "@/features/loyalty/server/loyalty-service";
import { AvatarView } from "@/features/game/components/avatar-view";
import { SocialNav, STAGES, stageOf } from "@/features/social-ui/nav";
import { Meter } from "@/features/social-ui/ui";
import "@/features/social-ui/social-ui.css";

export const dynamic = "force-dynamic";

type Cashback = { balances: { venueId: string; venueName: string; points: number }[] };
const fmt = (n: number) => n.toLocaleString("es-CR");
const when = (iso: string) => new Date(iso).toLocaleDateString("es-CR", { day: "numeric", month: "short" });

export default async function Page() {
  let data;
  try {
    const [wallet, me, cashback] = await Promise.all([getWallet(), getAvatarMe(), getLoyaltyAccount().catch(() => ({ balances: [] }))]);
    data = { wallet, me, cashback: cashback as unknown as Cashback };
  } catch (error) {
    return (
      <div className="page sx">
        <div className="page-head"><h1>Juego</h1></div>
        <ErrorState message={errorMessage(error)} />
      </div>
    );
  }
  const { wallet, me, cashback } = data;
  const stage = stageOf(wallet.level);
  const span = wallet.next_level ? wallet.next_level.xp_required - wallet.level_xp : 0;
  const into = wallet.xp - wallet.level_xp;
  const points = cashback.balances.reduce((a, b) => a + b.points, 0);
  const moves = [
    ...wallet.coin_history.map((h) => ({ at: h.at, label: h.reason || h.kind, value: `${h.amount > 0 ? "+" : ""}${h.amount} monedas` })),
    ...wallet.xp_history.map((h) => ({ at: h.at, label: h.reason || h.kind, value: `+${h.amount} XP` })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12);
  return (
    <div className="page sx">
      <div className="sx-stack">
        <SocialNav current="/juego" />
        <section className="sx-hero" aria-label="Tu avatar y nivel">
          <span className="sx-stage" data-stage={stage}><AvatarView card={me} size={140} label={`Tu avatar, @${me.username}`} /></span>
          <h1 style={{ margin: 0, fontSize: 24 }}>@{me.username}</h1>
          <div className="sx-row sx-wrap" style={{ justifyContent: "center" }}>
            <span className="sx-pill sx-pill-accent">Nivel {wallet.level}{wallet.level_title && wallet.level_title !== `Nivel ${wallet.level}` ? ` · ${wallet.level_title}` : ""}</span>
            <span className="sx-pill">{STAGES[stage].name}</span>
          </div>
          <div style={{ width: "100%", maxWidth: 360 }} className="sx-stack sx-tight">
            <Meter value={wallet.next_level ? into : 1} max={wallet.next_level ? span : 1} label="Progreso al próximo nivel" />
            <span className="sx-muted sx-xs">{wallet.next_level ? `${fmt(wallet.xp)} XP · faltan ${fmt(Math.max(wallet.next_level.xp_required - wallet.xp, 0))} para ${wallet.next_level.title}` : `${fmt(wallet.xp)} XP · nivel máximo`}</span>
          </div>
        </section>

        <section className="sx-grid3" aria-label="Tus saldos">
          <Link className="sx-bal" href="/tienda"><span className="sx-muted sx-sm">Avatar Coins</span><strong>{fmt(wallet.coins)}</strong><span className="sx-xs sx-muted">Solo para artículos del avatar</span></Link>
          <div className="sx-bal"><span className="sx-muted sx-sm">XP</span><strong>{fmt(wallet.xp)}</strong><span className="sx-xs sx-muted">Sin valor monetario</span></div>
          <div className="sx-bal"><span className="sx-muted sx-sm">Cashback</span><strong>{fmt(points)} pts</strong><span className="sx-xs sx-muted">1 punto = ₡1, lo da cada local</span></div>
        </section>
        {cashback.balances.length > 0 && (
          <ul className="sx-list sx-card" aria-label="Cashback por local">
            {cashback.balances.map((b) => <li key={b.venueId} className="sx-row sx-sm"><span className="sx-grow">{b.venueName}</span><strong>{fmt(b.points)} pts</strong></li>)}
          </ul>
        )}

        <nav className="sx-tiles" aria-label="Accesos">
          <Link className="sx-tile" href="/avatar"><Palette size={22} aria-hidden="true" />Mi avatar</Link>
          <Link className="sx-tile" href="/tienda"><ShoppingBag size={22} aria-hidden="true" />Tienda</Link>
          <Link className="sx-tile" href="/ranking"><Trophy size={22} aria-hidden="true" />Ranking</Link>
          <Link className="sx-tile" href="/bares"><Map size={22} aria-hidden="true" />Mapa de bares</Link>
          <Link className="sx-tile" href="/historias"><Sparkles size={22} aria-hidden="true" />Drink Stories</Link>
          <Link className="sx-tile" href="/amigos"><Users size={22} aria-hidden="true" />Amigos</Link>
        </nav>

        <section className="sx-stack sx-tight" aria-labelledby="evo-t">
          <h2 id="evo-t" className="sx-h">Evolución</h2>
          <ol className="sx-list">
            {STAGES.map((s, i) => (
              <li key={s.name} className="sx-person" style={i === stage ? { borderColor: "var(--sx-accent)" } : i > stage ? { opacity: 0.6 } : undefined}>
                <span className="sx-grow"><strong>{s.name}</strong><span className="sx-muted sx-sm">Desde el nivel {s.level}</span></span>
                <span className={`sx-pill ${i <= stage ? "sx-pill-ok" : ""}`}>{i === stage ? "Actual" : i < stage ? "Logrado" : "Bloqueado"}</span>
              </li>
            ))}
          </ol>
          <p className="sx-muted sx-xs" style={{ margin: 0 }}>Tu avatar suma un aro de luz en cada etapa. El XP viene de visitas verificadas, historias y amistades; no se premia consumir más.</p>
        </section>

        <section className="sx-stack sx-tight" aria-labelledby="ach-t">
          <h2 id="ach-t" className="sx-h sx-row"><Award size={18} aria-hidden="true" />Logros</h2>
          <ul className="sx-list">
            {wallet.achievements.map((a) => (
              <li key={a.code} className="sx-card sx-stack sx-tight" style={a.unlocked_at ? undefined : { opacity: 0.85 }}>
                <div className="sx-row"><strong className="sx-grow">{a.name}</strong><span className={`sx-pill ${a.unlocked_at ? "sx-pill-ok" : ""}`}>{a.unlocked_at ? "Logrado" : `${Math.min(a.progress, a.threshold)}/${a.threshold}`}</span></div>
                <span className="sx-muted sx-sm">{a.description}</span>
                {!a.unlocked_at && <Meter value={a.progress} max={a.threshold} label={`Progreso de ${a.name}`} />}
              </li>
            ))}
          </ul>
        </section>

        <section className="sx-stack sx-tight" aria-labelledby="mov-t">
          <h2 id="mov-t" className="sx-h">Movimientos</h2>
          {moves.length === 0 ? <p className="sx-empty">Todavía no hay movimientos. Se suman con pedidos entregados, historias y amistades.</p> : (
            <ul className="sx-list">
              {moves.map((m, i) => <li key={i} className="sx-person"><span className="sx-grow"><strong>{m.label}</strong><span className="sx-muted sx-xs">{when(m.at)}</span></span><strong>{m.value}</strong></li>)}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
