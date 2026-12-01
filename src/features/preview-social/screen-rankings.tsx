"use client";
import { ArrowDown, ArrowUp, Award, Compass, Crown, Flame, Trophy, Wallet, Zap } from "lucide-react"
import { useEffect, useState } from "react"
import { useApp } from "./app-context"
import { ACHIEVEMENTS, BARS, ZONES, bar, person } from "./data"
import { barRanking, cashbackTotal, explorationRanking, friendRanking, levelFor, levelOf, progressIn, xpAt, zonesCompleted, EARN, STAGES, stageOf, type Period, type RankRow } from "./store"
import { ACH_ICON } from "./screen-gift"
import { Chip, CoinGlyph, Empty, Meter, PersonAvatar, ScreenHeader, Seg, Skeleton, money, num, useFirstLoad } from "./ui"

const ROW = 68;
/** Lista con posiciones animadas: cada fila se traslada a su lugar cuando cambia el orden. */
export function RankList({ rows, me, unit, sub, sub2, listKey }: { rows: RankRow[]; me: string; unit: string; sub: (r: RankRow) => string; sub2?: (r: RankRow) => string; listKey: string }) {
  const order = rows.map((r) => r.id).join(",");
  const [baseline, setBaseline] = useState({ key: listKey, order });
  // Referencia de comparación: la última lista estable (se actualiza unos segundos después de cada cambio).
  useEffect(() => {
    if (baseline.key !== listKey) { const t = window.setTimeout(() => setBaseline({ key: listKey, order }), 0); return () => window.clearTimeout(t); }
    if (baseline.order === order) return;
    const t = window.setTimeout(() => setBaseline({ key: listKey, order }), 3200);
    return () => window.clearTimeout(t);
  }, [order, listKey, baseline]);
  const prev = baseline.key === listKey ? baseline.order.split(",") : [];
  return (
    <ol className="sp-rank" style={{ height: rows.length * ROW }} aria-label="Clasificación">
      {rows.map((r, i) => {
        const was = prev.indexOf(r.id);
        const delta = was >= 0 ? was - i : 0;
        const isMe = r.id === me;
        return (
          <li key={r.id} className="sp-rank-row" data-me={isMe} data-top={i < 3} style={{ transform: `translateY(${i * ROW}px)` }}>
            <span className="sp-rank-n" data-p={i + 1}>{i < 3 ? <Crown size={14} aria-hidden="true" /> : null}<span>{i + 1}</span></span>
            <PersonAvatar id={r.id} size={44} ring={i === 0} />
            <span className="sp-grow sp-rank-t"><strong>{isMe ? "Vos" : person(r.id).name}</strong><span className="sp-muted sp-sm">{sub(r)}</span>{sub2 && <span className="sp-muted sp-xs">{sub2(r)}</span>}</span>
            <span className="sp-rank-v"><strong>{num(r.value)}</strong><span className="sp-xs sp-muted">{unit}</span></span>
            {delta !== 0 && <span className="sp-delta" data-up={delta > 0} aria-label={delta > 0 ? `Subió ${delta}` : `Bajó ${-delta}`}>{delta > 0 ? <ArrowUp size={12} aria-hidden="true" /> : <ArrowDown size={12} aria-hidden="true" />}{Math.abs(delta)}</span>}
          </li>
        );
      })}
    </ol>
  );
}

type RankTab = "friends" | "bar" | "explore";
export function RankingsScreen() {
  const { state, go } = useApp();
  const loading = useFirstLoad("rankings");
  const [tab, setTab] = useState<RankTab>("friends");
  const [period, setPeriod] = useState<Period>("week");
  const [barId, setBarId] = useState(state.users[state.me].checkIn?.barId ?? state.users[state.me].visited[0] ?? BARS[0].id);
  const me = state.users[state.me];
  const friends = friendRanking(state, period);
  const barRows = barRanking(state, barId, period);
  const explore = explorationRanking(state).filter((r) => r.id === state.me || me.friends.includes(r.id));
  const myPos = friends.findIndex((r) => r.id === state.me) + 1;
  return (
    <div className="sp-screen">
      <ScreenHeader title="Rankings" sub="XP, exploración y logros" right={<button className="sp-btn sp-btn-ghost sp-btn-sm" onClick={() => go("achievements")}><Award size={16} aria-hidden="true" />Logros</button>} />
      <div className="sp-pad-x sp-stack">
        <Seg<RankTab> label="Tipo de ranking" value={tab} onChange={setTab} items={[{ id: "friends", label: "Amigos" }, { id: "bar", label: "Por bar" }, { id: "explore", label: "Exploración" }]} />
        {tab !== "explore" && <Seg<Period> label="Periodo" value={period} onChange={setPeriod} items={[{ id: "week", label: "Semanal" }, { id: "month", label: "Mensual" }, { id: "all", label: "Histórico" }]} />}
      </div>
      <button className="sp-wallet-strip" onClick={() => go("wallet")} aria-label="Ver tus saldos de cashback, Avatar Coins y XP">
        <Chip kind="xp" value={`${num(me.xp.all)} XP`} /><Chip kind="coins" value={num(me.coins)} /><Chip kind="cashback" value={`${num(cashbackTotal(me))} pts`} />
      </button>
      {loading ? <Skeleton rows={5} h={64} /> : (
        <div className="sp-pad-x sp-stack">
          {tab === "friends" && (<>
            <div className="sp-card sp-pad sp-row"><Trophy size={20} aria-hidden="true" /><span className="sp-grow"><strong>Vas #{myPos} entre tus amigos</strong><span className="sp-muted sp-sm block">Nivel {levelFor(me)} · {num(me.xp[period])} XP {period === "week" ? "esta semana" : period === "month" ? "este mes" : "en total"}</span></span></div>
            {friends.length <= 1 ? <Empty icon={<Trophy size={26} />} title="Agregá amigos para competir" text="El ranking compara tu XP con el de tus amigos." /> : <RankList rows={friends} me={state.me} unit="XP" listKey={`f-${period}`} sub={(r) => `${r.sub} bares · nivel ${levelOf(state.users[r.id].xp.all)}`} sub2={(r) => `${r.sub2} logros`} />}
            <p className="sp-muted sp-xs">El XP viene de explorar, compartir y organizar. Los pedidos suman un XP fijo y con tope diario; no se premia beber más.</p>
          </>)}
          {tab === "bar" && (<>
            <div className="sp-field"><label htmlFor="sp-rb">Bar</label><select id="sp-rb" className="sp-input" value={barId} onChange={(e) => setBarId(e.target.value)}>{BARS.map((b) => <option key={b.id} value={b.id}>{b.name} · {b.zone}</option>)}</select></div>
            {barRows.length === 0 ? <Empty icon={<Trophy size={26} />} title="Ranking vacío" text={`Nadie ha visitado ${bar(barId).name} todavía.`} /> : <RankList rows={barRows} me={state.me} unit="pts" listKey={`b-${barId}-${period}`} sub={(r) => `${r.sub} ${r.sub === 1 ? "visita" : "visitas"}`} />}
            <p className="sp-muted sp-xs">Se basa en visitas verificadas y participación en el bar, no en consumo de alcohol.</p>
          </>)}
          {tab === "explore" && (<>
            <div className="sp-card sp-pad sp-stack">
              <div className="sp-row"><Compass size={18} aria-hidden="true" /><strong>Tu exploración</strong></div>
              <div className="sp-grid3"><Stat v={me.visited.length} l="Bares únicos" /><Stat v={zonesCompleted(me.visited).length} l="Zonas completas" /><Stat v={ACHIEVEMENTS.filter((a) => me.achievements.includes(a.id) && (a.id.startsWith("explorer") || a.id === "zone")).length} l="Logros de exploración" /></div>
              {ZONES.map((z) => { const p = progressIn(me.visited, z); return <div key={z} className="sp-zone-mini"><span className="sp-sm">{z}</span><Meter value={p.done} max={p.total} label={`Zona ${z}`} tone={p.done === p.total ? "gold" : "violet"} /><span className="sp-xs sp-muted">{p.done}/{p.total}</span></div>; })}
            </div>
            <RankList rows={explore} me={state.me} unit="bares" listKey="exp" sub={(r) => `${r.sub} ${r.sub === 1 ? "zona completa" : "zonas completas"}`} sub2={(r) => `${r.sub2} logros de exploración`} />
          </>)}
        </div>
      )}
    </div>
  );
}
const Stat = ({ v, l }: { v: number; l: string }) => <div className="sp-stat"><strong>{v}</strong><span className="sp-xs sp-muted">{l}</span></div>;

// ---------------------------------------------------------------------------
export function WalletScreen() {
  const { state, pop, go } = useApp();
  const me = state.users[state.me];
  const [kind, setKind] = useState<"all" | "cashback" | "coins" | "xp">("all");
  const lvl = levelFor(me);
  const next = xpAt(lvl + 1), base = xpAt(lvl);
  const rows = state.ledger.filter((l) => l.user === state.me && (kind === "all" || l.kind === kind));
  const perBar = Object.entries(me.cashback).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  return (
    <div className="sp-screen">
      <ScreenHeader title="Saldos" sub="Tres saldos independientes" onBack={pop} />
      <div className="sp-pad sp-stack">
        <section className="sp-bal" data-kind="cashback" aria-label="Cashback">
          <div className="sp-row"><Wallet size={20} aria-hidden="true" /><h2 className="sp-h2 sp-grow">Cashback</h2><span className="sp-pill">Dinero del local</span></div>
          <p className="sp-bal-v">{num(cashbackTotal(me))} <span>pts = {money(cashbackTotal(me))}</span></p>
          <p className="sp-sm sp-muted">1 punto = ₡1. Lo financia y configura cada establecimiento; se usa como descuento según sus reglas (en esta maqueta, hasta 30% del pedido).</p>
          {perBar.length > 0 ? <ul className="sp-list sp-list-tight">{perBar.map(([id, v]) => <li key={id} className="sp-row sp-sm"><span className="sp-grow">{bar(id).name}</span><strong>{num(v)} pts</strong><span className="sp-muted">· {bar(id).cashbackPct}%</span></li>)}</ul> : <p className="sp-sm sp-muted">Sin saldo todavía. Se acredita con pedidos elegibles.</p>}
        </section>
        <section className="sp-bal" data-kind="coins" aria-label="Avatar Coins">
          <div className="sp-row"><CoinGlyph size={20} /><h2 className="sp-h2 sp-grow">Avatar Coins</h2><span className="sp-pill">Moneda virtual</span></div>
          <p className="sp-bal-v">{num(me.coins)}</p>
          <p className="sp-sm sp-muted">Sirven solo para artículos del avatar. Se ganan con compras elegibles, logros y subidas de nivel, o con paquetes de pago.</p>
          <div className="sp-two"><button className="sp-btn sp-btn-sm" onClick={() => go("coins")}>Comprar monedas</button><button className="sp-btn sp-btn-ghost sp-btn-sm" onClick={() => go("shop")}>Ir a la tienda</button></div>
        </section>
        <section className="sp-bal" data-kind="xp" aria-label="XP">
          <div className="sp-row"><Zap size={20} aria-hidden="true" /><h2 className="sp-h2 sp-grow">XP</h2><span className="sp-pill">Sin valor monetario</span></div>
          <p className="sp-bal-v">{num(me.xp.all)} <span>Nivel {lvl} · {STAGES[stageOf(lvl)].name}</span></p>
          <Meter value={me.xp.all - base} max={next - base} label={`Progreso al nivel ${lvl + 1}`} />
          <p className="sp-sm sp-muted">{num(next - me.xp.all)} XP para el nivel {lvl + 1}. Se gana explorando bares (+{EARN.unlock}), con check-ins (+{EARN.checkIn}), historias (+{EARN.story}) y salidas (+{EARN.plan}). No se puede comprar ni canjear.</p>
        </section>
        <section className="sp-stack">
          <h2 className="sp-h2">Movimientos</h2>
          <Seg<typeof kind> label="Filtrar movimientos" value={kind} onChange={setKind} items={[{ id: "all", label: "Todos" }, { id: "cashback", label: "Cashback" }, { id: "coins", label: "Coins" }, { id: "xp", label: "XP" }]} />
          {rows.length === 0 ? <Empty icon={<Flame size={26} />} title="Sin movimientos" text="Tus acreditaciones y canjes aparecerán acá." /> : (
            <ul className="sp-list">{rows.map((l) => (
              <li key={l.id} className="sp-ledger" data-kind={l.kind}>
                <span className="sp-ledger-ic" aria-hidden="true">{l.kind === "cashback" ? <Wallet size={16} /> : l.kind === "coins" ? <CoinGlyph /> : <Zap size={16} />}</span>
                <span className="sp-grow"><strong>{l.label}</strong><span className="sp-muted sp-xs block">{l.ago}</span></span>
                <strong data-neg={l.delta < 0}>{l.delta > 0 ? "+" : "−"}{num(Math.abs(l.delta))}{l.kind === "xp" ? " XP" : l.kind === "cashback" ? " pts" : ""}</strong>
              </li>
            ))}</ul>
          )}
        </section>
      </div>
    </div>
  );
}

export function AchievementsScreen() {
  const { state, pop } = useApp();
  const me = state.users[state.me];
  return (
    <div className="sp-screen">
      <ScreenHeader title="Logros" sub={`${me.achievements.length} de ${ACHIEVEMENTS.length} desbloqueados`} onBack={pop} />
      <ul className="sp-list sp-pad">
        {ACHIEVEMENTS.map((a) => { const on = me.achievements.includes(a.id); return (
          <li key={a.id} className="sp-card sp-pad sp-row sp-ach-card" data-on={on}><span className="sp-ach-ic" aria-hidden="true">{ACH_ICON[a.icon]}</span><span className="sp-grow"><strong>{a.name}</strong><span className="sp-muted sp-sm block">{a.desc}</span></span><span className="sp-pill" data-st={on ? "going" : undefined}>{on ? "Desbloqueado" : "Pendiente"}</span></li>
        ); })}
      </ul>
    </div>
  );
}
