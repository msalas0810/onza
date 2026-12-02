import Link from "next/link";
import { ErrorState } from "@/components/ui/primitives";
import { errorMessage } from "@/lib/errors";
import { getVenues } from "@/features/catalog/server/queries";
import { getFriendsBoard, getVenueBoard } from "@/features/game/server/game-service";
import { SocialNav } from "@/features/social-ui/nav";
import { RankList } from "@/features/social-ui/ui";
import "@/features/social-ui/social-ui.css";

export const dynamic = "force-dynamic";
const METRICS = [
  { id: "xp", label: "Actividad (XP)", unit: "XP" },
  { id: "venues", label: "Exploración", unit: "bares" },
  { id: "achievements", label: "Logros", unit: "logros" },
] as const;

async function load(view: "amigos" | "bar", metric: (typeof METRICS)[number]["id"], local?: string) {
  try {
    const venues = (await getVenues()).filter((v) => v.open_state === "open" || v.id === local);
    const venue = venues.find((v) => v.id === local) ?? venues[0];
    const friends = view === "amigos" ? await getFriendsBoard(metric) : [];
    const board = view === "bar" && venue ? await getVenueBoard(venue.id) : null;
    return { ok: true as const, venues, venue, friends, board };
  } catch (error) {
    return { ok: false as const, error: errorMessage(error) };
  }
}

export default async function Page({ searchParams }: { searchParams: Promise<{ vista?: string; metrica?: string; local?: string }> }) {
  const { vista, metrica, local } = await searchParams;
  const view = vista === "bar" ? "bar" : "amigos";
  const metric = METRICS.find((m) => m.id === metrica) ?? METRICS[0];
  const data = await load(view, metric.id, local);
  if (!data.ok)
    return (
      <div className="page sx">
        <div className="page-head"><h1>Ranking</h1></div>
        <ErrorState message={data.error} />
      </div>
    );
  const { venues, venue, friends, board } = data;
  const mePos = friends.find((e) => e.me)?.rank;
  return (
    <div className="page sx">
      <div className="sx-stack">
        <SocialNav current="/ranking" />
        <h1 style={{ margin: 0 }}>Ranking</h1>
        <nav className="sx-nav" aria-label="Tipo de ranking">
          <Link className="sx-chip" href="/ranking?vista=amigos" aria-current={view === "amigos"}>Entre amistades</Link>
          <Link className="sx-chip" href="/ranking?vista=bar" aria-current={view === "bar"}>Por bar</Link>
        </nav>
        {view === "amigos" ? (
          <section className="sx-stack sx-tight" aria-labelledby="fr-t">
            <h2 id="fr-t" className="sx-vh">Entre amistades</h2>
            <nav className="sx-nav" aria-label="Qué se mide">
              {METRICS.map((m) => <Link key={m.id} className="sx-chip" href={`/ranking?vista=amigos&metrica=${m.id}`} aria-current={m.id === metric.id}>{m.label}</Link>)}
            </nav>
            {mePos && <div className="sx-card"><strong>Vas #{mePos}</strong> <span className="sx-muted">entre tus amistades</span></div>}
            <RankList rows={friends.map((e) => ({ id: e.avatar.user_id, me: e.me, value: e.value ?? 0, avatar: e.avatar }))} unit={metric.unit} empty="Agregá amistades para competir con ellas." />
            <p className="sx-muted sx-xs" style={{ margin: 0 }}>Solo lo ven las amistades aceptadas entre sí. No se clasifica por cantidad de alcohol.</p>
          </section>
        ) : (
          <section className="sx-stack sx-tight" aria-labelledby="bar-t">
            <h2 id="bar-t" className="sx-vh">Por bar</h2>
            <nav className="sx-nav" aria-label="Bar">
              {venues.map((v) => <Link key={v.id} className="sx-chip" href={`/ranking?vista=bar&local=${v.id}`} aria-current={v.id === venue?.id}>{v.name}</Link>)}
            </nav>
            {board && !board.participating && <div className="sx-note">No estás participando. <Link href="/avatar">Activalo en tu avatar</Link> para aparecer.</div>}
            {board && <RankList rows={board.entries.map((e) => ({ id: e.avatar.user_id, me: e.me, value: e.visits ?? e.value ?? 0, avatar: e.avatar, sub: `${e.visits ?? 0} visitas verificadas` }))} unit="visitas" empty="Todavía nadie participa en el ranking de este bar." />}
            <p className="sx-muted sx-xs" style={{ margin: 0 }}>Visitas verificadas (pedidos entregados).</p>
          </section>
        )}
      </div>
    </div>
  );
}
