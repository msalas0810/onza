"use client";
import { CalendarDays, Check, EyeOff, Eye, MapPin, Minus, Plus, ShoppingBag, Trophy, Users, Wine, Camera, Ban } from "lucide-react"
import { useState } from "react"
import { useApp } from "./app-context"
import { EVENTS, bar, barMenu, person, product, soldOut } from "./data"
import { barRanking, cartTotal, levelFor, maxRedeem, mutualFriends, presentAt, PURCHASE_XP_CAP, type Period } from "./store"
import { RankList } from "./screen-rankings"
import { DrinkTile } from "./screen-home"
import { BarCover, Chip, Empty, PersonAvatar, ScreenHeader, Seg, Sheet, fmtWhen, money, num } from "./ui"

type BarTab = "community" | "ranking" | "menu" | "events";
const first = (id: string) => person(id).name.split(" ")[0];

export function BarScreen({ param }: { param: string }) {
  const [id, initialTab, highlight] = param.split("|");
  const b = bar(id);
  const { state, dispatch, pop, go, open } = useApp();
  const [tab, setTab] = useState<BarTab>((initialTab as BarTab) || "community");
  const me = state.users[state.me];
  const here = me.checkIn?.barId === b.id;
  const visited = me.visited.includes(b.id);
  const present = presentAt(state, b.id);
  const cart = me.cart?.barId === b.id ? me.cart : null;
  return (
    <div className="sp-screen sp-screen-flush">
      <div className="sp-bar-hero">
        <BarCover b={b} className="sp-bar-hero-img" />
        <button className="sp-icon-btn sp-hero-back" onClick={pop} aria-label="Volver"><span aria-hidden="true">‹</span></button>
        <div className="sp-bar-hero-t">
          <span className="sp-logo-tile" style={{ ["--h" as string]: b.hue }} aria-hidden="true">{b.name[0]}</span>
          <div><h1 className="sp-h1">{b.name}</h1><p className="sp-sm">{b.zone} · {b.cat} · {b.open}</p></div>
        </div>
      </div>
      <div className="sp-pad sp-stack">
        <p>{b.about}</p>
        <div className="sp-row sp-wrap">
          {here ? <span className="sp-pill sp-pill-ok"><Check size={14} aria-hidden="true" />Check-in activo</span> : <button className="sp-btn" onClick={() => dispatch({ t: "checkIn", barId: b.id })}><MapPin size={16} aria-hidden="true" />{visited ? "Hacer check-in" : "Check-in y desbloquear"}</button>}
          <button className="sp-btn sp-btn-ghost" onClick={() => setTab("menu")}><Wine size={16} aria-hidden="true" />Abrir el menú</button>
          {b.realSlug && <a className="sp-btn sp-btn-ghost" href={`/v/${b.realSlug}`}><ShoppingBag size={16} aria-hidden="true" />Pedir en ONZA</a>}
          <button className="sp-btn sp-btn-ghost" onClick={() => dispatch({ t: "favorite", barId: b.id })} aria-pressed={me.favorites.includes(b.id)}>{me.favorites.includes(b.id) ? "En favoritos" : "Favorito"}</button>
        </div>
        <button className="sp-presence-chip" onClick={() => go("presence", b.id)} aria-label={`${present.length} personas presentes. Ver quiénes`}>
          <span className="sp-faces">{present.slice(0, 5).map((p) => <PersonAvatar key={p.id} id={p.id} size={32} />)}</span>
          <span className="sp-grow"><strong>{present.length} {present.length === 1 ? "persona presente" : "personas presentes"}</strong><span className="sp-muted sp-sm">Solo quienes comparten su presencia</span></span>
          <Users size={18} aria-hidden="true" />
        </button>
        {!visited && <p className="sp-muted sp-sm">Este bar está por descubrir. Hacé check-in para desbloquearlo, sumar XP y entrar a su ranking.</p>}
      </div>
      <div className="sp-pad-x"><Seg<BarTab> label="Secciones del bar" value={tab} onChange={setTab} items={[{ id: "community", label: "Comunidad" }, { id: "ranking", label: "Ranking" }, { id: "menu", label: "Menú" }, { id: "events", label: "Eventos" }]} /></div>
      <div className="sp-pad">
        {tab === "community" && <Community barId={b.id} />}
        {tab === "ranking" && <BarRanking barId={b.id} />}
        {tab === "menu" && <Menu barId={b.id} highlight={highlight} />}
        {tab === "events" && <Events barId={b.id} />}
      </div>
      {cart && tab === "menu" && (
        <button className="sp-cartbar" onClick={() => open({ k: "cart" })}>
          <ShoppingBag size={18} aria-hidden="true" /><span className="sp-grow">Ver pedido · {cart.lines.reduce((a, l) => a + l.qty, 0)} {cart.lines.reduce((a, l) => a + l.qty, 0) === 1 ? "bebida" : "bebidas"}</span><strong>{money(cartTotal(me))}</strong>
        </button>
      )}
    </div>
  );
}

function Community({ barId }: { barId: string }) {
  const { state, go, open } = useApp();
  const me = state.users[state.me];
  const present = presentAt(state, barId).filter((p) => p.id !== state.me);
  const friends = me.friends.filter((f) => state.users[f].visited.includes(barId));
  const stories = state.stories.filter((s) => s.barId === barId);
  return (
    <div className="sp-stack">
      <section><div className="sp-row"><h2 className="sp-h2 sp-grow">Presentes ahora</h2><button className="sp-btn sp-btn-ghost sp-btn-sm" onClick={() => go("presence", barId)}>Ver todos</button></div>
        {present.length === 0 ? <Empty icon={<Users size={26} />} title="Nadie comparte su presencia" text="Cuando alguien haga check-in y la active, aparecerá acá." /> : (
          <ul className="sp-faces-grid">{present.slice(0, 8).map((p) => <li key={p.id}><button className="sp-face" onClick={() => open({ k: "person", id: p.id, barId })}><PersonAvatar id={p.id} size={52} status /><span>{first(p.id)}</span></button></li>)}</ul>
        )}
      </section>
      <section><h2 className="sp-h2">Tus amigos que lo visitaron</h2>
        {friends.length === 0 ? <p className="sp-muted sp-sm">Ninguno todavía. Podés invitarlos desde Salidas.</p> : (
          <ul className="sp-faces-grid">{friends.map((f) => <li key={f}><button className="sp-face" onClick={() => open({ k: "person", id: f, barId })}><PersonAvatar id={f} size={52} /><span>{first(f)}</span></button></li>)}</ul>
        )}
      </section>
      <section><h2 className="sp-h2">Historias desde el bar</h2>
        {stories.length === 0 ? <Empty icon={<Camera size={26} />} title="Sin historias hoy" text="Publicá la primera desde la pantalla de Inicio." /> : (
          <ul className="sp-story-row">{stories.map((s) => <li key={s.id}><button className="sp-story" onClick={() => open({ k: "story", id: s.id })} aria-label={`Historia de ${first(s.who)}`}><span className="sp-story-ring"><PersonAvatar id={s.who} size={58} /></span><span className="sp-story-n">{first(s.who)}</span><span className="sp-story-b sp-muted">{s.ago}</span></button></li>)}</ul>
        )}
      </section>
    </div>
  );
}

function BarRanking({ barId }: { barId: string }) {
  const { state } = useApp();
  const [period, setPeriod] = useState<Period>("week");
  const rows = barRanking(state, barId, period);
  const pos = rows.findIndex((r) => r.id === state.me);
  return (
    <div className="sp-stack">
      <Seg<Period> label="Periodo" value={period} onChange={setPeriod} items={[{ id: "week", label: "Semanal" }, { id: "month", label: "Mensual" }, { id: "all", label: "Histórico" }]} />
      {pos >= 0 ? <div className="sp-card sp-pad sp-row"><Trophy size={20} aria-hidden="true" /><span className="sp-grow"><strong>Tu posición: #{pos + 1}</strong><span className="sp-muted sp-sm"> de {rows.length} personas</span></span></div>
        : <div className="sp-card sp-pad sp-sm">Todavía no estás en este ranking. Desbloqueá el bar con un check-in.</div>}
      {rows.length === 0 ? <Empty icon={<Trophy size={26} />} title="Ranking vacío" text="Nadie ha visitado este bar todavía." /> : (
        <RankList rows={rows} me={state.me} unit="pts" sub={(r) => `${r.sub} ${r.sub === 1 ? "visita" : "visitas"}`} listKey={`bar-${barId}-${period}`} />
      )}
      <p className="sp-muted sp-xs">Puntos por visitas verificadas y participación (historias, regalos, salidas). No se clasifica por cantidad de alcohol consumido.</p>
    </div>
  );
}

function Menu({ barId, highlight }: { barId: string; highlight?: string }) {
  const { state, dispatch, toast } = useApp();
  const b = bar(barId);
  const items = barMenu(barId);
  const [filter, setFilter] = useState<"all" | "zero">("all");
  const list = items.filter((p) => filter === "all" || !p.alcohol);
  return (
    <div className="sp-stack">
      <div className="sp-row sp-between"><h2 className="sp-h2">Menú</h2><Seg<"all" | "zero"> label="Tipo de bebida" value={filter} onChange={setFilter} items={[{ id: "all", label: "Todo" }, { id: "zero", label: "Sin alcohol" }]} /></div>
      <p className="sp-muted sp-xs">Pedido simulado: no se envía a ningún local ni se cobra. Cashback del bar: {b.cashbackPct}% (1 punto = ₡1).</p>
      <ul className="sp-list">
        {list.map((p) => {
          const out = soldOut(barId, p.id);
          const inCart = state.users[state.me].cart?.barId === barId ? state.users[state.me].cart?.lines.find((l) => l.productId === p.id)?.qty ?? 0 : 0;
          return (
            <li key={p.id} className="sp-card sp-product" data-hl={highlight === p.id} data-out={out}>
              <DrinkTile id={p.id} size={72} />
              <div className="sp-grow"><strong>{p.name}</strong><p className="sp-muted sp-sm">{p.desc}</p>
                <p className="sp-row sp-wrap"><strong>{money(p.price)}</strong>{!p.alcohol && <span className="sp-pill sp-pill-ok">Sin alcohol</span>}{p.alcohol && <span className="sp-pill">+18</span>}{out && <span className="sp-pill sp-pill-warn">Agotado</span>}</p></div>
              <button className="sp-btn sp-btn-sm" disabled={out} onClick={() => { dispatch({ t: "addToCart", barId, productId: p.id }); toast(`${p.name} agregado al pedido`); }} aria-label={`Agregar ${p.name} al pedido`}><Plus size={16} aria-hidden="true" />{inCart > 0 ? inCart : "Agregar"}</button>
            </li>
          );
        })}
      </ul>
      {list.length === 0 && <Empty icon={<Wine size={26} />} title="Sin bebidas en esta categoría" text="Probá con «Todo»." />}
    </div>
  );
}

function Events({ barId }: { barId: string }) {
  const { state, dispatch, go, toast } = useApp();
  const list = EVENTS.filter((e) => e.barId === barId);
  return (
    <div className="sp-stack">
      <h2 className="sp-h2">Próximas actividades</h2>
      <ul className="sp-list">
        {list.map((e) => {
          const going = state.eventGoing[e.id] ?? [];
          const on = going.includes(state.me);
          const friends = going.filter((g) => state.users[state.me].friends.includes(g));
          return (
            <li key={e.id} className="sp-card sp-pad sp-stack">
              <div className="sp-row"><CalendarDays size={18} aria-hidden="true" /><strong className="sp-grow">{e.title}</strong><span className="sp-sm">{fmtWhen(e.when)}</span></div>
              <p className="sp-muted">{e.desc}</p>
              <p className="sp-sm">{going.length + 0} {going.length === 1 ? "persona confirmó" : "personas confirmaron"}{friends.length ? ` · ${friends.map(first).join(", ")} de tus amigos` : ""}</p>
              <div className="sp-row sp-wrap">
                <button className="sp-btn sp-btn-sm" data-variant={on ? "on" : undefined} aria-pressed={on} onClick={() => { dispatch({ t: "eventGoing", eventId: e.id }); toast(on ? "Quitaste tu confirmación" : "Confirmaste tu asistencia"); }}>{on ? <><Check size={16} aria-hidden="true" />Voy</> : "Confirmar asistencia"}</button>
                <button className="sp-btn sp-btn-ghost sp-btn-sm" onClick={() => go("planNew", barId)}>Invitar amigos</button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
export function CartSheet({ onClose }: { onClose: () => void }) {
  const { state, dispatch } = useApp();
  const me = state.users[state.me];
  const cart = me.cart;
  const [redeem, setRedeem] = useState(false);
  const [done, setDone] = useState<null | { cash: number; coins: number; xp: boolean; paid: number; drinks: number; orderId: string }>(null);
  const [failed, setFailed] = useState(false);
  const b = cart ? bar(cart.barId) : null;
  const total = cartTotal(me);
  const max = maxRedeem(me);
  const use = redeem ? max : 0;
  const paid = total - use;
  const confirm = () => {
    if (!b) return;
    const drinks = cart ? cart.lines.reduce((a, l) => a + (product(l.productId)?.drink === false ? 0 : l.qty), 0) : 0;
    dispatch({ t: "placeOrder", redeem: use });
    setDone({ cash: Math.floor((paid * b.cashbackPct) / 100), coins: Math.floor(paid / 250), xp: me.purchaseXp < PURCHASE_XP_CAP, paid, drinks, orderId: "" });
  };
  return (
    <Sheet open onClose={onClose} title="Tu pedido" tall>
      {done ? (
        <div className="sp-done" role="status">
          <div className="sp-done-ic"><Check size={30} aria-hidden="true" /></div>
          <h3 className="sp-h2">Pedido simulado confirmado</h3>
          <p className="sp-muted">No se envió a ningún local ni se cobró. Así se acreditaría:</p>
          <p className="sp-pill sp-pill-violet">{done.drinks > 0 ? `+${done.drinks} ${done.drinks === 1 ? "drink registrado" : "drinks registrados"} · Pedido ONZA` : "La comida no se cuenta como drink"}</p>
          <div className="sp-row sp-wrap sp-center"><Chip kind="cashback" value={`+${num(done.cash)} pts`} /><Chip kind="coins" value={`+${num(done.coins)}`} />{done.xp && <Chip kind="xp" value="+20 XP" />}</div>
          <button className="sp-btn sp-btn-lg" onClick={onClose}>Listo</button>
        </div>
      ) : !cart || !b ? <Empty icon={<ShoppingBag size={26} />} title="Tu pedido está vacío" text="Agregá bebidas desde el menú de un bar." /> : (
        <div className="sp-stack">
          <p className="sp-muted sp-sm">En {b.name}. Pedido simulado.</p>
          <ul className="sp-list">
            {cart.lines.map((l) => { const p = product(l.productId)!; return (
              <li key={l.productId} className="sp-row sp-cart-line"><DrinkTile id={p.id} size={48} /><span className="sp-grow"><strong>{p.name}</strong><span className="sp-muted sp-sm">{money(p.price)}</span></span>
                <span className="sp-qty"><button className="sp-icon-btn" onClick={() => dispatch({ t: "setQty", productId: l.productId, qty: l.qty - 1 })} aria-label={`Quitar una ${p.name}`}><Minus size={16} aria-hidden="true" /></button><span aria-live="polite">{l.qty}</span><button className="sp-icon-btn" onClick={() => dispatch({ t: "setQty", productId: l.productId, qty: l.qty + 1 })} aria-label={`Agregar una ${p.name}`}><Plus size={16} aria-hidden="true" /></button></span></li>
            ); })}
          </ul>
          <label className="sp-switch-row"><input type="checkbox" checked={redeem} disabled={max <= 0} onChange={(e) => setRedeem(e.target.checked)} /><span className="sp-grow"><strong>Usar cashback de {b.name}</strong><span className="sp-muted sp-sm">{max > 0 ? `Hasta ${num(max)} pts (tope ${30}% del pedido, regla del local). Saldo: ${num(me.cashback[b.id] ?? 0)} pts` : "Sin saldo disponible en este bar"}</span></span></label>
          <dl className="sp-sum"><div><dt>Subtotal</dt><dd>{money(total)}</dd></div>{use > 0 && <div><dt>Cashback (1 pt = ₡1)</dt><dd>−{money(use)}</dd></div>}<div className="sp-sum-t"><dt>Total simulado</dt><dd>{money(paid)}</dd></div></dl>
          <p className="sp-muted sp-xs">Ganarías {num(Math.floor((paid * b.cashbackPct) / 100))} pts de cashback ({b.cashbackPct}%), {Math.floor(paid / 250)} Avatar Coins y 20 XP (con tope diario).</p>
          {failed && <p className="sp-err" role="alert">Pago fallido (simulado): no se registró ningún drink ni se acreditó nada. Podés reintentar.</p>}
          <button className="sp-btn sp-btn-lg" onClick={confirm}>Confirmar pedido (simulado)</button>
          <button className="sp-btn sp-btn-ghost sp-btn-sm" onClick={() => { dispatch({ t: "failOrder" }); setFailed(true); }}>Simular pago fallido</button>
        </div>
      )}
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
export function PresenceScreen({ barId }: { barId: string }) {
  const { state, dispatch, pop, open, toast } = useApp();
  const b = bar(barId);
  const me = state.users[state.me];
  const here = me.checkIn?.barId === barId;
  const present = presentAt(state, barId).filter((p) => p.id !== state.me && !me.blocked.includes(p.id) && !state.users[p.id].blocked.includes(state.me));
  const [status, setStatus] = useState(me.status);
  const [showBlocked, setShowBlocked] = useState(false);
  return (
    <div className="sp-screen">
      <ScreenHeader title={`En ${b.name}`} sub="Presencia voluntaria" onBack={pop} />
      <section className="sp-card sp-pad sp-stack" aria-label="Tu presencia">
        <div className="sp-row"><span className="sp-grow"><strong>Tu presencia</strong><span className="sp-muted sp-sm block">{here ? "Estás en este bar" : "No estás en este bar"}</span></span>
          {here ? <span className="sp-pill sp-pill-ok">Activa</span> : <button className="sp-btn sp-btn-sm" onClick={() => dispatch({ t: "checkIn", barId })}>Check-in</button>}</div>
        <label className="sp-switch-row"><input type="checkbox" checked={me.visible} onChange={(e) => { dispatch({ t: "setVisible", v: e.target.checked }); toast(e.target.checked ? "Ahora sos visible para otras personas del bar" : "Presencia oculta: nadie te ve y no ves a nadie", "info"); }} />
          <span className="sp-grow"><strong>{me.visible ? <Eye size={16} aria-hidden="true" /> : <EyeOff size={16} aria-hidden="true" />} Mostrar mi presencia</strong><span className="sp-muted sp-sm block">Apagala cuando quieras. Solo se muestra tu avatar y tu estado, nunca tu ubicación exacta.</span></span></label>
        <div className="sp-field"><label htmlFor="sp-status">Estado social (opcional)</label>
          <div className="sp-row"><input id="sp-status" className="sp-input sp-grow" maxLength={60} value={status} onChange={(e) => setStatus(e.target.value)} placeholder="Ej: Abierto a conocer gente" /><button className="sp-btn sp-btn-sm" onClick={() => { dispatch({ t: "setStatus", v: status }); toast("Estado actualizado"); }}>Guardar</button></div></div>
        <div className="sp-field"><label htmlFor="sp-auto">Finalizar mi presencia automáticamente</label>
          <select id="sp-auto" className="sp-input" value={me.autoEnd} onChange={(e) => dispatch({ t: "setAutoEnd", v: e.target.value as typeof me.autoEnd })}>
            <option value="3h">A las 3 horas</option><option value="close">Al cierre del bar</option><option value="off">Solo cuando yo la finalice</option>
          </select></div>
        {here && <button className="sp-btn sp-btn-ghost" onClick={() => { dispatch({ t: "endPresence" }); toast("Presencia finalizada. ¡Buen camino!"); }}>Finalizar mi presencia ahora</button>}
        <button className="sp-btn sp-btn-ghost sp-btn-sm" aria-expanded={showBlocked} onClick={() => setShowBlocked((v) => !v)}><Ban size={16} aria-hidden="true" />Usuarios bloqueados ({me.blocked.length})</button>
        {showBlocked && (me.blocked.length === 0 ? <p className="sp-muted sp-sm">No bloqueaste a nadie.</p> : <ul className="sp-list">{me.blocked.map((x) => <li key={x} className="sp-row"><PersonAvatar id={x} size={34} /><span className="sp-grow">{person(x).name}</span><button className="sp-btn sp-btn-ghost sp-btn-sm" onClick={() => dispatch({ t: "unblock", id: x })}>Desbloquear</button></li>)}</ul>)}
      </section>
      <h2 className="sp-h2 sp-pad-x">Personas presentes</h2>
      {!here ? <Empty icon={<MapPin size={26} />} title="Hacé check-in para ver a las demás personas" text="La presencia es recíproca: para ver quién está, tenés que estar en el bar." />
        : !me.visible ? <Empty icon={<EyeOff size={26} />} title="Tu presencia está oculta" text="Para ver a otras personas, activá «Mostrar mi presencia»." action={<button className="sp-btn" onClick={() => dispatch({ t: "setVisible", v: true })}>Mostrar mi presencia</button>} />
        : present.length === 0 ? <Empty icon={<Users size={26} />} title="Nadie más comparte su presencia ahora" text="Volvé en un rato o invitá a tus amigos." />
        : (
          <ul className="sp-list sp-pad-x">
            {present.map((p) => {
              const u = state.users[p.id];
              const mf = mutualFriends(state, state.me, p.id).length;
              return (
                <li key={p.id}><button className="sp-card sp-person" onClick={() => open({ k: "person", id: p.id, barId })}>
                  <PersonAvatar id={p.id} size={52} status />
                  <span className="sp-grow"><strong>{p.name}</strong><span className="sp-muted sp-sm block">@{p.handle} · Nivel {levelFor(u)}</span>
                    <span className="sp-sm block">{mf} {mf === 1 ? "amigo en común" : "amigos en común"}</span>{u.status && <span className="sp-quote">“{u.status}”</span>}</span>
                  <span className="sp-pill"><Wine size={13} aria-hidden="true" />Trago</span>
                </button></li>
              );
            })}
          </ul>
        )}
    </div>
  );
}
