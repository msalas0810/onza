import Link from "next/link";
import { ErrorState } from "@/components/ui/primitives";
import { errorMessage } from "@/lib/errors";
import { getAvatarMe, getBarMap, getFriendsBoard, getNationalBoard, getVenueBoard, getWallet } from "@/features/game/server/game-service";
import { getLoyaltyAccount } from "@/features/loyalty/server/loyalty-service";
import { getSocialOverview } from "@/features/social/server/social-service";
import { AvatarView } from "@/features/game/components/avatar-view";
import { STAGES, stageOf } from "@/features/social-ui/nav";
import { Meter, RankList } from "@/features/social-ui/ui";
import "@/features/social-ui/social-ui.css";

export const dynamic = "force-dynamic";

const RANKINGS = [
  { id: "amigos", label: "Amigos" },
  { id: "bar", label: "Mi bar" },
  { id: "costa-rica", label: "Costa Rica" },
] as const;
const METRICS = [
  { id: "xp", label: "XP", unit: "XP" },
  { id: "venues", label: "Exploración", unit: "bares" },
  { id: "achievements", label: "Logros", unit: "logros" },
] as const;
type Ranking = (typeof RANKINGS)[number]["id"];
type Metric = (typeof METRICS)[number]["id"];

type Cashback = { balances: { venueId: string; venueName: string; points: number }[] };
const fmt = (n: number) => n.toLocaleString("es-CR");
const when = (iso: string) => new Date(iso).toLocaleDateString("es-CR", { day: "numeric", month: "short" });

/** Ranking elegido en la URL. «Mi bar» usa solo bares ya desbloqueados por la persona. */
async function loadRanking(ranking: Ranking, metric: Metric, unlocked: { id: string; name: string }[], local: string | undefined, checkinVenue: string | null) {
  if (ranking === "amigos") return { entries: await getFriendsBoard(metric), board: null, venue: null };
  if (ranking === "costa-rica") return { entries: await getNationalBoard(metric), board: null, venue: null };
  const venue = unlocked.find((v) => v.id === local) ?? unlocked.find((v) => v.id === checkinVenue) ?? unlocked[0] ?? null;
  if (!venue) return { entries: [], board: null, venue: null };
  const board = await getVenueBoard(venue.id);
  return { entries: board.entries, board, venue };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ ranking?: string; metrica?: string; local?: string }> }) {
  const { ranking: rankingParam, metrica, local } = await searchParams;
  const ranking: Ranking = RANKINGS.some((r) => r.id === rankingParam) ? (rankingParam as Ranking) : "amigos";
  const metric: Metric = METRICS.find((m) => m.id === metrica)?.id ?? "xp";
  let data;
  try {
    const [wallet, me, cashback, map, overview] = await Promise.all([
      getWallet(),
      getAvatarMe(),
      getLoyaltyAccount().catch(() => ({ balances: [] })),
      getBarMap(),
      getSocialOverview(),
    ]);
    const unlocked = map.venues.filter((v) => v.unlocked && v.name).map((v) => ({ id: v.venueId, name: v.name ?? "" }));
    const rank = await loadRanking(ranking, metric, unlocked, local, overview.checkin?.venueId ?? null);
    data = { wallet, me, cashback: cashback as unknown as Cashback, map, unlocked, rank };
  } catch (error) {
    return (
      <div className="page sx">
        <div className="page-head"><h1>Juego</h1></div>
        <ErrorState message={errorMessage(error)} />
      </div>
    );
  }
  const { wallet, me, cashback, map, unlocked, rank } = data;
  const stage = stageOf(wallet.level);
  const span = wallet.next_level ? wallet.next_level.xp_required - wallet.level_xp : 0;
  const into = wallet.xp - wallet.level_xp;
  const points = cashback.balances.reduce((a, b) => a + b.points, 0);
  const mePos = rank.entries.find((e) => e.me)?.rank;
  const moves = [
    ...wallet.coin_history.map((h) => ({ at: h.at, label: h.reason || h.kind, value: `${h.amount > 0 ? "+" : ""}${h.amount} monedas` })),
    ...wallet.xp_history.map((h) => ({ at: h.at, label: h.reason || h.kind, value: `+${h.amount} XP` })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12);
  const rankingHref = (r: Ranking, extra = "") => `/juego?ranking=${r}${extra}`;
  const metricLabel = METRICS.find((m) => m.id === metric)?.unit ?? "XP";
  return (
    <div className="page sx">
      <div className="sx-stack">
        <section className="sx-hero" aria-label="Tu nivel">
          <span className="sx-stage" data-stage={stage}><AvatarView card={me} size={112} label={`Tu avatar, @${me.username}`} /></span>
          <h1 style={{ margin: 0, fontSize: 22 }}>@{me.username}</h1>
          <div className="sx-row sx-wrap" style={{ justifyContent: "center" }}>
            <span className="sx-pill sx-pill-accent">Nivel {wallet.level}{wallet.level_title && wallet.level_title !== `Nivel ${wallet.level}` ? ` · ${wallet.level_title}` : ""}</span>
            <span className="sx-pill">{STAGES[stage].name}</span>
          </div>
          <div style={{ width: "100%", maxWidth: 360 }} className="sx-stack sx-tight">
            <Meter value={wallet.next_level ? into : 1} max={wallet.next_level ? span : 1} label="Progreso al próximo nivel" />
            <span className="sx-muted sx-xs">{wallet.next_level ? `${fmt(wallet.xp)} XP · faltan ${fmt(Math.max(wallet.next_level.xp_required - wallet.xp, 0))} para ${wallet.next_level.title}` : `${fmt(wallet.xp)} XP · nivel máximo`}</span>
          </div>
        </section>

        <section className="sx-stack sx-tight" aria-labelledby="rank-t">
          <h2 id="rank-t" className="sx-h">Ranking</h2>
          <nav className="sx-nav" aria-label="Ranking">
            {RANKINGS.map((r) => <Link key={r.id} className="sx-chip" href={rankingHref(r.id)} aria-current={r.id === ranking ? "page" : undefined}>{r.label}</Link>)}
          </nav>
          {ranking !== "bar" && (
            <nav className="sx-nav" aria-label="Qué se mide">
              {METRICS.map((m) => <Link key={m.id} className="sx-chip" href={rankingHref(ranking, `&metrica=${m.id}`)} aria-current={m.id === metric}>{m.label}</Link>)}
            </nav>
          )}
          {ranking === "bar" && (
            unlocked.length === 0 ? (
              <p className="sx-empty">Desbloqueá un bar con un pedido entregado para ver su ranking.</p>
            ) : (
              <nav className="sx-nav" aria-label="Bar">
                {unlocked.map((v) => <Link key={v.id} className="sx-chip" href={rankingHref("bar", `&local=${v.id}`)} aria-current={rank.venue?.id === v.id}>{v.name}</Link>)}
              </nav>
            )
          )}
          {ranking === "bar" && rank.board && !rank.board.participating && (
            <div className="sx-note">No estás participando. <Link href="/avatar">Activalo en tu avatar</Link> para aparecer.</div>
          )}
          {mePos && <div className="sx-card"><strong>Vas #{mePos}</strong> <span className="sx-muted">{ranking === "amigos" ? "entre tus amistades" : ranking === "bar" ? "en este bar" : "en Costa Rica"}</span></div>}
          <RankList
            rows={rank.entries.map((e) => ({ id: e.avatar.user_id, me: e.me, value: (ranking === "bar" ? e.visits : e.value) ?? 0, avatar: e.avatar, sub: ranking === "bar" ? `${e.visits ?? 0} visitas verificadas` : undefined }))}
            unit={ranking === "bar" ? "visitas" : metricLabel}
            empty={ranking === "amigos" ? "Agregá amistades para competir con ellas." : ranking === "bar" ? "Todavía nadie participa en el ranking de este bar." : "Todavía nadie aparece en el ranking nacional."}
          />
          <p className="sx-muted sx-xs" style={{ margin: 0 }}>
            {ranking === "amigos" && "Solo lo ven las amistades aceptadas entre sí."}
            {ranking === "bar" && "Visitas verificadas (pedidos entregados). Solo aparecen quienes activaron el ranking en su avatar."}
            {ranking === "costa-rica" && "Solo aparecen quienes activaron «Aparecer en el ranking de cada bar» en su avatar. No se clasifica por alcohol."}
          </p>
        </section>

        <section className="sx-grid3" aria-label="Tus saldos">
          <Link className="sx-bal" href="/avatar?vista=tienda"><span className="sx-muted sx-sm">Avatar Coins</span><strong>{fmt(wallet.coins)}</strong><span className="sx-xs sx-muted">Solo para artículos del avatar</span></Link>
          <div className="sx-bal"><span className="sx-muted sx-sm">XP</span><strong>{fmt(wallet.xp)}</strong><span className="sx-xs sx-muted">Sin valor monetario</span></div>
          <div className="sx-bal"><span className="sx-muted sx-sm">Cashback</span><strong>{fmt(points)} pts</strong><span className="sx-xs sx-muted">1 punto = ₡1, lo da cada local</span></div>
        </section>
        {cashback.balances.length > 0 && (
          <ul className="sx-list sx-card" aria-label="Cashback por local">
            {cashback.balances.map((b) => <li key={b.venueId} className="sx-row sx-sm"><span className="sx-grow">{b.venueName}</span><strong>{fmt(b.points)} pts</strong></li>)}
          </ul>
        )}

        <section className="sx-stack sx-tight" aria-labelledby="bares-t">
          <h2 id="bares-t" className="sx-h">Bares desbloqueados</h2>
          {unlocked.length === 0 ? <p className="sx-empty">Todavía no desbloqueaste ningún bar. Se desbloquea con un pedido entregado ahí.</p> : (
            <ul className="sx-list">
              {map.venues.filter((v) => v.unlocked).map((v) => (
                <li key={v.venueId} className="sx-person"><span className="sx-grow"><strong>{v.name}</strong><span className="sx-muted sx-xs">{v.zone}{v.first_visit_at ? ` · desde ${when(v.first_visit_at)}` : ""}</span></span><span className="sx-pill">{v.visits} visitas</span></li>
              ))}
            </ul>
          )}
          <Link className="sx-muted sx-sm" href="/bares">Ver el mapa · {map.total - map.unlocked} por desbloquear</Link>
        </section>

        <section className="sx-stack sx-tight" aria-labelledby="ach-t">
          <h2 id="ach-t" className="sx-h">Desafíos y logros</h2>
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

        <details className="sx-stack sx-tight">
          <summary className="sx-h" style={{ cursor: "pointer" }}>Niveles y movimientos</summary>
          <ol className="sx-list">
            {STAGES.map((s, i) => (
              <li key={s.name} className="sx-person" style={i === stage ? { borderColor: "var(--sx-accent)" } : i > stage ? { opacity: 0.6 } : undefined}>
                <span className="sx-grow"><strong>{s.name}</strong><span className="sx-muted sx-sm">Desde el nivel {s.level}</span></span>
                <span className={`sx-pill ${i <= stage ? "sx-pill-ok" : ""}`}>{i === stage ? "Actual" : i < stage ? "Logrado" : "Bloqueado"}</span>
              </li>
            ))}
          </ol>
          <p className="sx-muted sx-xs" style={{ margin: 0 }}>El XP viene de visitas verificadas, historias y amistades; no se premia consumir más.</p>
          {moves.length === 0 ? <p className="sx-empty">Todavía no hay movimientos. Se suman con pedidos entregados, historias y amistades.</p> : (
            <ul className="sx-list">
              {moves.map((m, i) => <li key={i} className="sx-person"><span className="sx-grow"><strong>{m.label}</strong><span className="sx-muted sx-xs">{when(m.at)}</span></span><strong>{m.value}</strong></li>)}
            </ul>
          )}
        </details>
      </div>
    </div>
  );
}
