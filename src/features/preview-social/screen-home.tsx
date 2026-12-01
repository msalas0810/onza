"use client";
import { Bell, CalendarDays, Camera, ChevronRight, Flame, Gift, Heart, MapPin, MessageCircle, PartyPopper, Plus, Send, Share2, Sparkles, Users, Wine, X } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { OnzaLogo } from "@/components/ui/brand"
import { useApp } from "./app-context"
import { bar, barMenu, person, product, type Post } from "./data"
import { DrinksPostBody, NightCard } from "./screen-drinks";
import { dateStr, photoUrl, totalsFor } from "./drinks";
import { planGoing, planLeader, presentAt, unread, type Plan } from "./store"
import { BarCover, CoinGlyph, Empty, PersonAvatar, ScreenHeader, Sheet, Skeleton, fmtWhen, money, num, useFirstLoad } from "./ui"

const first = (id: string) => person(id).name.split(" ")[0];
const seenStories = new Set<string>();

function DrinkTile({ id, size = 64 }: { id: string; size?: number }) {
  const p = product(id);
  // eslint-disable-next-line @next/next/no-img-element
  return <span className="sp-drink" style={{ width: size, height: size }}>{p && <img src={photoUrl(p.img)} alt="" width={size} height={size} loading="lazy" />}</span>;
}
export { DrinkTile };

export function HomeScreen() {
  const { state, go, setTab, open } = useApp();
  const loading = useFirstLoad("home");
  const me = state.users[state.me];
  const pendingGifts = state.gifts.filter((g) => g.to === state.me && g.status === "pending");
  const stories = state.stories.filter((s) => !me.blocked.includes(s.who) && (s.who === state.me || me.friends.includes(s.who)));
  const posts = state.posts.filter((p) => {
    if (me.blocked.includes(p.who)) return false;
    if (p.kind === "gift") { const g = state.gifts.find((x) => x.id === p.ref); return !!g && (g.to === state.me || g.from === state.me); }
    return p.who === state.me || me.friends.includes(p.who);
  });
  const plans = state.plans.filter((p) => state.me in p.invited);
  const tonight = totalsFor(state, state.me, { date: dateStr() });
  return (
    <div className="sp-screen">
      <header className="sp-home-h">
        <OnzaLogo size="header" />
        <div className="sp-home-r">
          <button className="sp-coinbtn" onClick={() => go("coins")} aria-label={`Avatar Coins: ${num(me.coins)}. Comprar monedas`}><CoinGlyph size={18} /><span>{num(me.coins)}</span></button>
          <button className="sp-icon-btn sp-bell" onClick={() => go("notifications")} aria-label={`Notificaciones${unread(state) ? `, ${unread(state)} sin leer` : ""}`}>
            <Bell size={22} aria-hidden="true" />{unread(state) > 0 && <span className="sp-badge">{unread(state)}</span>}
          </button>
        </div>
      </header>
      <div className="sp-greet">
        <button className="sp-greet-b" onClick={() => setTab("profile")} aria-label="Abrir tu perfil"><PersonAvatar id={state.me} size={52} ring /></button>
        <div><p className="sp-muted sp-sm">Buenas noches</p><h1 className="sp-h1">Hola, {first(state.me)}</h1></div>
      </div>

      <section className="sp-mynight-card" aria-label="Mi noche">
        <button className="sp-mn-body" onClick={() => go("drinks")} aria-label={`Mis drinks: ${tonight.total} registrados hoy. Abrir`}>
          <span className="sp-mn-n" aria-hidden="true">{tonight.total}</span>
          <span className="sp-grow"><strong>Mi noche</strong><span className="sp-sm block">{tonight.total === 0 ? "Todavía sin drinks registrados" : `${tonight.total === 1 ? "1 drink registrado" : `${tonight.total} drinks registrados`} · ${tonight.order} ONZA · ${tonight.manual} manual`}</span></span>
        </button>
        <button className="sp-btn sp-btn-sm sp-btn-add" onClick={() => open({ k: "addDrink" })}><Plus size={16} aria-hidden="true" />Agregar drink</button>
      </section>

      {pendingGifts.length > 0 && (
        <button className="sp-gift-banner" onClick={() => open({ k: "giftView", id: pendingGifts[0].id })}>
          <span className="sp-gift-ic"><Gift size={22} aria-hidden="true" /></span>
          <span className="sp-grow"><strong>{first(pendingGifts[0].from)} te envió un trago</strong><span className="sp-muted sp-sm">{product(pendingGifts[0].productId)?.name} · {bar(pendingGifts[0].barId).name}</span></span>
          <span className="sp-pill">Abrir</span>
        </button>
      )}

      <section aria-label="Historias" className="sp-stories">
        <button className="sp-story sp-story-add" onClick={() => open({ k: "storyNew" })} aria-label="Publicar tu historia">
          <span className="sp-story-ring sp-story-ring-add"><PersonAvatar id={state.me} size={58} /><span className="sp-story-plus"><Plus size={14} aria-hidden="true" /></span></span>
          <span className="sp-story-n">Tu historia</span><span className="sp-story-b sp-muted">Nueva</span>
        </button>
        {stories.map((s) => (
          <button key={s.id} className="sp-story" onClick={() => { seenStories.add(s.id); open({ k: "story", id: s.id }); }} aria-label={`Historia de ${first(s.who)} en ${bar(s.barId).name}, ${s.ago}`}>
            <span className="sp-story-ring" data-seen={seenStories.has(s.id)}><PersonAvatar id={s.who} size={58} /></span>
            <span className="sp-story-n">{first(s.who)}</span>
            <span className="sp-story-b sp-muted">{bar(s.barId).name}</span>
          </button>
        ))}
        {stories.length === 0 && <p className="sp-muted sp-sm sp-pad">Tus amigos todavía no publicaron historias hoy.</p>}
      </section>

      <button className="sp-plan-strip" onClick={() => go("plans")}>
        <CalendarDays size={20} aria-hidden="true" />
        <span className="sp-grow"><strong>Salidas con amigos</strong><span className="sp-muted sp-sm">{plans.length ? `${plans.length} ${plans.length === 1 ? "plan" : "planes"} · ${plans[0].title}` : "Organizá la primera"}</span></span>
        <ChevronRight size={18} aria-hidden="true" />
      </button>

      <section aria-label="Actividad" className="sp-feed">
        <h2 className="sp-h2">Actividad de tus amigos</h2>
        {loading ? <Skeleton rows={3} h={150} /> : posts.length === 0 ? (
          <Empty icon={<Users size={28} />} title="Todavía no hay actividad" text="Cuando tus amigos hagan check-in o desbloqueen bares, lo vas a ver acá." action={<button className="sp-btn" onClick={() => go("plans")}>Ver amigos y salidas</button>} />
        ) : posts.map((p) => <PostCard key={p.id} p={p} />)}
      </section>
    </div>
  );
}

function PostCard({ p }: { p: Post }) {
  return p.kind === "drinks" ? <DrinksPost p={p} /> : <BasicPost p={p} />;
}

/** Publicación «Mi noche»: contador, bebida, lugar, foto y compañía, siempre al día con los registros actuales. */
function DrinksPost({ p }: { p: Post }) {
  const { state, dispatch, go, open, setTab, toast } = useApp();
  const sh = state.shares.find((x) => x.id === p.ref);
  const mine = p.who === state.me;
  const liked = (state.likes[p.id] ?? []).includes(state.me);
  const barId = sh?.barId ?? state.users[p.who].checkIn?.barId;
  const present = !mine && !!barId && state.users[p.who].checkIn?.barId === barId && state.users[p.who].visible;
  return (
    <article className="sp-card sp-post" data-kind="drinks">
      <div className="sp-post-h">
        <button className="sp-plain" onClick={() => (mine ? setTab("profile") : open({ k: "person", id: p.who, barId }))} aria-label={`Ver a ${first(p.who)}`}><PersonAvatar id={p.who} size={44} status /></button>
        <div className="sp-grow"><p className="sp-post-t"><strong>{mine ? "Vos" : first(p.who)}</strong> compartió su noche</p><p className="sp-muted sp-sm sp-row"><span className="sp-kind" aria-hidden="true"><Wine size={16} /></span>{p.ago}</p></div>
      </div>
      {sh && <DrinksPostBody shareId={sh.id} />}
      <div className="sp-post-a">
        <button className="sp-act" data-on={liked} aria-pressed={liked} onClick={() => dispatch({ t: "like", postId: p.id })}><Heart size={18} aria-hidden="true" fill={liked ? "currentColor" : "none"} /><span>{(state.likes[p.id] ?? []).length}</span><span className="sp-vh">Reaccionar</span></button>
        <button className="sp-act" onClick={() => open({ k: "comments", postId: p.id })}><MessageCircle size={18} aria-hidden="true" /><span>{(state.comments[p.id] ?? []).length}</span><span className="sp-vh">Comentar</span></button>
        <button className="sp-act" onClick={() => { try { void navigator.clipboard?.writeText(`https://onza.example/preview/social#${p.id}`); } catch { /* sin portapapeles */ } toast("Enlace copiado (simulado)", "info"); }}><Share2 size={18} aria-hidden="true" /><span className="sp-vh">Compartir</span></button>
      </div>
      <div className="sp-row sp-wrap">
        <button className="sp-btn sp-btn-ghost sp-btn-sm" onClick={() => (mine ? setTab("profile") : go("user", p.who))}>Ver perfil</button>
        {barId && <button className="sp-btn sp-btn-ghost sp-btn-sm" onClick={() => go("bar", barId)}>Ver bar</button>}
        {present && <button className="sp-btn sp-btn-sm" onClick={() => open({ k: "person", id: p.who, barId })}><Wine size={16} aria-hidden="true" />Enviar un trago</button>}
      </div>
    </article>
  );
}

function BasicPost({ p }: { p: Post }) {
  const { state, dispatch, go, setTab, open, toast } = useApp();
  const liked = (state.likes[p.id] ?? []).includes(state.me);
  const likeCount = (state.likes[p.id] ?? []).length;
  const comments = (state.comments[p.id] ?? []).length;
  const b = p.barId ? bar(p.barId) : null;
  const mine = p.who === state.me;
  const here = b ? presentAt(state, b.id).filter((x) => x.id !== state.me) : [];
  const icon = { drinks: <Wine size={16} />, presence: <MapPin size={16} />, unlock: <Sparkles size={16} />, levelup: <Flame size={16} />, gift: <Gift size={16} />, plan: <CalendarDays size={16} /> }[p.kind];
  const text = p.kind === "gift" && state.gifts.find((g) => g.id === p.ref)?.from !== state.me ? p.text : p.kind === "gift" ? "enviaste un trago" : p.text;
  return (
    <article className="sp-card sp-post" data-kind={p.kind}>
      <div className="sp-post-h">
        <button className="sp-plain" onClick={() => (mine ? setTab("profile") : open({ k: "person", id: p.who }))} aria-label={`Ver a ${first(p.who)}`}><PersonAvatar id={p.who} size={44} status /></button>
        <div className="sp-grow"><p className="sp-post-t"><strong>{mine ? "Vos" : first(p.who)}</strong> {text}</p><p className="sp-muted sp-sm sp-row"><span className="sp-kind" aria-hidden="true">{icon}</span>{p.ago}</p></div>
      </div>
      {b && (
        <button className="sp-post-bar" onClick={() => go("bar", b.id)} aria-label={`Abrir ${b.name}`}>
          <BarCover b={b} /><span className="sp-post-bar-t"><strong>{b.name}</strong><span>{b.zone} · {b.cat}</span></span>
        </button>
      )}
      <div className="sp-post-a">
        <button className="sp-act" data-on={liked} aria-pressed={liked} onClick={() => dispatch({ t: "like", postId: p.id })}><Heart size={18} aria-hidden="true" fill={liked ? "currentColor" : "none"} /><span>{likeCount}</span><span className="sp-vh">Me gusta</span></button>
        <button className="sp-act" onClick={() => open({ k: "comments", postId: p.id })}><MessageCircle size={18} aria-hidden="true" /><span>{comments}</span><span className="sp-vh">Comentarios</span></button>
        <button className="sp-act" onClick={() => { try { void navigator.clipboard?.writeText(`https://onza.example/preview/social#${p.id}`); } catch { /* sin portapapeles */ } toast("Enlace copiado (simulado)", "info"); }}><Share2 size={18} aria-hidden="true" /><span className="sp-vh">Compartir</span></button>
        <span className="sp-grow" />
        {p.kind === "presence" && b && (here.length > 0 || !mine) && <button className="sp-btn sp-btn-sm" onClick={() => open({ k: "person", id: p.who, barId: b.id })}><Wine size={16} aria-hidden="true" />Enviar un trago</button>}
        {p.kind === "unlock" && b && <button className="sp-btn sp-btn-sm" onClick={() => go("bar", b.id)}>Ver bar</button>}
        {p.kind === "levelup" && !mine && <button className="sp-btn sp-btn-sm" onClick={() => { if (!liked) dispatch({ t: "like", postId: p.id }); toast(`Felicitaste a ${first(p.who)}`); }}><PartyPopper size={16} aria-hidden="true" />Felicitar</button>}
        {p.kind === "gift" && p.ref && <button className="sp-btn sp-btn-sm" onClick={() => open({ k: "giftView", id: p.ref! })}>Ver regalo</button>}
        {p.kind === "plan" && p.ref && <button className="sp-btn sp-btn-sm" onClick={() => go("plan", p.ref)}>Responder</button>}
      </div>
    </article>
  );
}

// ---------------------------------------------------------------------------
export function CommentsSheet({ postId, onClose }: { postId: string; onClose: () => void }) {
  const { state, dispatch } = useApp();
  const [text, setText] = useState("");
  const list = state.comments[postId] ?? [];
  const submit = () => { if (text.trim()) { dispatch({ t: "comment", postId, text }); setText(""); } };
  return (
    <Sheet open onClose={onClose} title="Comentarios">
      {list.length === 0 ? <Empty icon={<MessageCircle size={26} />} title="Sin comentarios" text="Sé la primera persona en comentar." /> : (
        <ul className="sp-list">{list.map((c) => <li key={c.id} className="sp-comment"><PersonAvatar id={c.who} size={36} /><div><strong>{first(c.who)}</strong><p>{c.text}</p></div></li>)}</ul>
      )}
      <form className="sp-compose" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <label className="sp-vh" htmlFor="sp-cm">Escribí un comentario</label>
        <input id="sp-cm" className="sp-input" value={text} maxLength={140} onChange={(e) => setText(e.target.value)} placeholder="Escribí un comentario" />
        <button className="sp-btn" type="submit" disabled={!text.trim()} aria-label="Enviar comentario"><Send size={18} aria-hidden="true" /></button>
      </form>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
const REACTIONS = [{ id: "fire", Icon: Flame, label: "Fuego" }, { id: "heart", Icon: Heart, label: "Me encanta" }, { id: "party", Icon: PartyPopper, label: "Salud" }, { id: "wine", Icon: Wine, label: "Brindis" }];
/* eslint-disable @next/next/no-img-element */
export function StoryViewer({ id, onClose }: { id: string; onClose: () => void }) {
  const { state, dispatch, go, toast, close } = useApp();
  const list = state.stories.filter((s) => s.who === state.me || state.users[state.me].friends.includes(s.who));
  const [idx, setIdx] = useState(Math.max(0, list.findIndex((s) => s.id === id)));
  const [sent, setSent] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [paused, setPaused] = useState(false);
  const timer = useRef<number | null>(null);
  const s = list[idx];
  useEffect(() => {
    if (!s) return;
    seenStories.add(s.id);
    if (paused) return;
    timer.current = window.setTimeout(() => (idx < list.length - 1 ? (setIdx(idx + 1), setSent([])) : onClose()), 7000);
    return () => { if (timer.current) window.clearTimeout(timer.current); };
  }, [idx, paused, s, list.length, onClose]);
  if (!s) return null;
  const b = bar(s.barId);
  const p = product(s.productId);
  const mine = state.reactions[s.id]?.[state.me];
  const goBar = (menu?: boolean) => { close(); go("bar", menu ? `${b.id}|menu|${s.productId}` : b.id); };
  return (
    <div className="sp-story-view" role="dialog" aria-modal="true" aria-label={`Historia de ${first(s.who)}`} style={{ ["--h" as string]: b.hue }}>
      <div className="sp-story-bars" aria-hidden="true">{list.map((x, i) => <span key={x.id} data-done={i < idx} data-cur={i === idx} data-paused={paused}><i /></span>)}</div>
      <div className="sp-story-top">
        <PersonAvatar id={s.who} size={40} />
        <div className="sp-grow"><strong>{s.who === state.me ? "Tu historia" : first(s.who)}</strong><p className="sp-sm">{b.name} · {s.ago}</p></div>
        <button className="sp-icon-btn" onClick={() => setPaused((v) => !v)} aria-pressed={paused} aria-label={paused ? "Reanudar" : "Pausar"}>{paused ? "▶" : "❚❚"}</button>
        <button className="sp-icon-btn" onClick={onClose} aria-label="Cerrar historia"><X size={22} aria-hidden="true" /></button>
      </div>
      <div className="sp-story-media" data-video={s.video}>
        <BarCover b={b} className="sp-story-bg" />
        <div className="sp-story-shot">{p && <img src={photoUrl(p.img)} alt={p.name} />}</div>
        {s.video && <span className="sp-videotag"><i aria-hidden="true" />Video · 0:07</span>}
      </div>
      <button className="sp-story-nav sp-story-prev" disabled={idx === 0} onClick={() => { setIdx(idx - 1); setSent([]); }} aria-label="Historia anterior" />
      <button className="sp-story-nav sp-story-next" onClick={() => (idx < list.length - 1 ? (setIdx(idx + 1), setSent([])) : onClose())} aria-label="Historia siguiente" />
      <div className="sp-story-bot">
        {s.shareId && <NightCard uid={s.who} show={state.shares.find((x) => x.id === s.shareId)?.show} people={state.shares.find((x) => x.id === s.shareId)?.people} date={state.shares.find((x) => x.id === s.shareId)?.date} barId={state.shares.find((x) => x.id === s.shareId)?.barId} photo={state.shares.find((x) => x.id === s.shareId)?.photo} />}
        <p className="sp-story-cap">{s.caption}</p>
        {p && <div className="sp-story-drink"><DrinkTile id={p.id} size={44} /><div className="sp-grow"><strong>{p.name}</strong><span className="sp-sm">{p.kind} · {money(p.price)}</span></div><button className="sp-btn sp-btn-sm" onClick={() => goBar(true)}>Ver en el menú</button></div>}
        <div className="sp-story-act">
          {REACTIONS.map(({ id: rid, Icon, label }) => (
            <button key={rid} className="sp-react" data-on={mine === rid} aria-pressed={mine === rid} onClick={() => { dispatch({ t: "react", storyId: s.id, emoji: rid }); if (mine !== rid) toast(`Reaccionaste con «${label}»`); }} aria-label={label}><Icon size={20} aria-hidden="true" /></button>
          ))}
          <button className="sp-btn sp-btn-ghost sp-btn-sm" onClick={() => goBar()}><MapPin size={16} aria-hidden="true" />Ver bar</button>
        </div>
        {s.who !== state.me && (
          <form className="sp-compose sp-compose-dark" onSubmit={(e) => { e.preventDefault(); if (msg.trim()) { setSent([...sent, msg.trim()]); setMsg(""); toast(`Mensaje enviado a ${first(s.who)} (simulado)`); } }} onFocus={() => setPaused(true)}>
            <label className="sp-vh" htmlFor="sp-msg">Enviar mensaje</label>
            <input id="sp-msg" className="sp-input" value={msg} maxLength={80} onChange={(e) => setMsg(e.target.value)} placeholder={`Enviá un mensaje a ${first(s.who)}`} />
            <button className="sp-btn" type="submit" disabled={!msg.trim()} aria-label="Enviar mensaje"><Send size={18} aria-hidden="true" /></button>
          </form>
        )}
        {sent.map((m, i) => <p key={i} className="sp-bubble">{m}</p>)}
      </div>
    </div>
  );
}

export function StoryComposer({ onClose }: { onClose: () => void }) {
  const { state, dispatch, toast } = useApp();
  const visited = state.users[state.me].visited;
  const [barId, setBarId] = useState(state.users[state.me].checkIn?.barId ?? visited[0] ?? "");
  const menu = barId ? barMenu(barId).filter((m) => m.drink !== false) : [];
  const [pid, setPid] = useState("");
  const [cap, setCap] = useState("");
  const chosen = menu.find((m) => m.id === pid) ?? menu[0];
  return (
    <Sheet open onClose={onClose} title="Nueva historia" tall>
      {visited.length === 0 ? <Empty icon={<Camera size={26} />} title="Primero desbloqueá un bar" text="Las historias se publican desde bares que ya visitaste." /> : (
        <form className="sp-form" onSubmit={(e) => { e.preventDefault(); if (!chosen) return; dispatch({ t: "addStory", barId, productId: chosen.id, caption: cap }); toast("Historia publicada · +15 XP"); onClose(); }}>
          <p className="sp-muted sp-sm">Maqueta: la foto se arma con la bebida elegida; no se usa la cámara.</p>
          <div className="sp-field"><label htmlFor="sp-sb">Bar</label><select id="sp-sb" className="sp-input" value={barId} onChange={(e) => { setBarId(e.target.value); setPid(""); }}>{visited.map((v) => <option key={v} value={v}>{bar(v).name}</option>)}</select></div>
          <fieldset className="sp-field"><legend>Bebida</legend>
            <div className="sp-pick">{menu.slice(0, 8).map((m) => <button type="button" key={m.id} className="sp-pick-b" data-on={chosen?.id === m.id} aria-pressed={chosen?.id === m.id} onClick={() => setPid(m.id)}><DrinkTile id={m.id} size={48} /><span>{m.name}</span></button>)}</div>
          </fieldset>
          <div className="sp-field"><label htmlFor="sp-sc">Texto (opcional)</label><input id="sp-sc" className="sp-input" maxLength={80} value={cap} onChange={(e) => setCap(e.target.value)} placeholder="Contá qué estás tomando" /></div>
          <button className="sp-btn sp-btn-lg" type="submit">Publicar historia</button>
        </form>
      )}
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
export function NotificationsScreen() {
  const { state, dispatch, pop, openRef } = useApp();
  const loading = useFirstLoad("notifs", 300);
  const list = state.notifs.filter((n) => n.to === state.me);
  const reqOf = (ref?: string) => state.requests.find((r) => r.id === ref && r.status === "pending" && r.to === state.me);
  return (
    <div className="sp-screen">
      <ScreenHeader title="Notificaciones" onBack={pop} right={unread(state) > 0 ? <button className="sp-btn sp-btn-ghost sp-btn-sm" onClick={() => dispatch({ t: "readAll" })}>Marcar leídas</button> : undefined} />
      {loading ? <Skeleton rows={5} h={72} /> : list.length === 0 ? <Empty icon={<Bell size={28} />} title="Todo al día" text="No tenés notificaciones por ahora." /> : (
        <ul className="sp-list">
          {list.map((n) => {
            const req = n.kind === "friend-request" ? reqOf(n.ref) : undefined;
            return (
              <li key={n.id} className="sp-notif" data-read={n.read} data-kind={n.kind}>
                <button className="sp-notif-b" onClick={() => { dispatch({ t: "read", id: n.id }); openRef(n.kind, n.ref, n.barId); }}>
                  <span className="sp-notif-ic" aria-hidden="true">{{ gift: <Gift size={18} />, "friend-arrived": <MapPin size={18} />, unlock: <Sparkles size={18} />, levelup: <Flame size={18} />, coins: <CoinGlyph size={18} />, plan: <CalendarDays size={18} />, rank: <Users size={18} />, "friend-request": <Users size={18} />, delivered: <Gift size={18} />, achievement: <Sparkles size={18} /> }[n.kind]}</span>
                  <span className="sp-grow"><strong>{n.title}</strong><span className="sp-muted sp-sm">{n.body}</span><span className="sp-muted sp-xs">{n.ago}</span></span>
                  {!n.read && <span className="sp-unread" aria-label="Sin leer" />}
                </button>
                {req && (
                  <div className="sp-notif-act">
                    <button className="sp-btn sp-btn-sm" onClick={() => dispatch({ t: "respondRequest", id: req.id, accept: true })}>Aceptar</button>
                    <button className="sp-btn sp-btn-ghost sp-btn-sm" onClick={() => dispatch({ t: "respondRequest", id: req.id, accept: false })}>Ahora no</button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
export function PlansScreen() {
  const { state, pop, go } = useApp();
  const plans = state.plans.filter((p) => state.me in p.invited);
  return (
    <div className="sp-screen">
      <ScreenHeader title="Salidas" sub="Planes con tus amigos" onBack={pop} right={<button className="sp-btn sp-btn-sm" onClick={() => go("planNew")}><Plus size={16} aria-hidden="true" />Nueva</button>} />
      {plans.length === 0 ? <Empty icon={<CalendarDays size={28} />} title="Sin salidas todavía" text="Creá una, elegí bares candidatos e invitá a tus amigos." action={<button className="sp-btn" onClick={() => go("planNew")}>Crear salida</button>} /> : (
        <ul className="sp-list">{plans.map((p) => <li key={p.id}><PlanCard plan={p} /></li>)}</ul>
      )}
    </div>
  );
}
function PlanCard({ plan }: { plan: Plan }) {
  const { state, go } = useApp();
  const b = bar(planLeader(plan));
  const mine = plan.invited[state.me];
  return (
    <button className="sp-card sp-plan" onClick={() => go("plan", plan.id)}>
      <BarCover b={b} />
      <span className="sp-plan-b">
        <strong className="sp-h2">{plan.title}</strong>
        <span className="sp-sm">{fmtWhen(plan.when)}</span>
        <span className="sp-sm">{Object.keys(plan.invited).length} invitados, {planGoing(plan)} confirmados</span>
        <span className="sp-row sp-wrap">{Object.keys(plan.invited).slice(0, 6).map((id) => <PersonAvatar key={id} id={id} size={30} />)}</span>
        {mine === "invited" && <span className="sp-pill sp-pill-warn">Falta tu respuesta</span>}
      </span>
    </button>
  );
}

export function PlanScreen({ id }: { id: string }) {
  const { state, dispatch, pop, go, toast, open } = useApp();
  const plan = state.plans.find((p) => p.id === id);
  if (!plan) return <div className="sp-screen"><ScreenHeader title="Salida" onBack={pop} /><Empty icon={<CalendarDays size={28} />} title="No encontramos esta salida" text="Puede que se haya eliminado." /></div>;
  const mine = plan.invited[state.me];
  const votes = (bid: string) => Object.values(plan.votes).filter((v) => v === bid).length;
  const lead = planLeader(plan);
  const myVote = plan.votes[state.me];
  const statusLabel = { going: "Va", maybe: "Tal vez", invited: "Pendiente", declined: "No va" } as const;
  return (
    <div className="sp-screen">
      <ScreenHeader title={plan.title} sub={fmtWhen(plan.when)} onBack={pop} right={<button className="sp-icon-btn" aria-label="Compartir invitación" onClick={() => { try { void navigator.clipboard?.writeText(`https://onza.example/preview/social/salida/${plan.id}`); } catch { /* sin portapapeles */ } toast("Invitación copiada (simulado)", "info"); }}><Share2 size={20} aria-hidden="true" /></button>} />
      <div className="sp-card sp-pad">
        <p className="sp-muted sp-sm">Organiza {first(plan.host)}</p>
        {plan.note && <p>{plan.note}</p>}
        <p className="sp-sm"><strong>{Object.keys(plan.invited).length} invitados, {planGoing(plan)} confirmados</strong></p>
        {mine && (
          <div className="sp-row sp-wrap" role="group" aria-label="Tu respuesta">
            {(["going", "maybe", "declined"] as const).map((s) => <button key={s} className="sp-btn sp-btn-sm" data-variant={mine === s ? "on" : "off"} aria-pressed={mine === s} onClick={() => { dispatch({ t: "rsvp", planId: plan.id, status: s }); toast(s === "going" ? "Confirmaste tu asistencia" : s === "maybe" ? "Marcaste «tal vez»" : "Avisamos que no vas"); }}>{{ going: "Voy", maybe: "Tal vez", declined: "No voy" }[s]}</button>)}
          </div>
        )}
      </div>
      <h2 className="sp-h2 sp-pad-x">Votá el bar</h2>
      <ul className="sp-list">
        {plan.barOptions.map((bid) => {
          const total = Math.max(1, Object.keys(plan.votes).length);
          return (
            <li key={bid} className="sp-vote" data-lead={bid === lead && votes(bid) > 0}>
              <button className="sp-vote-b" disabled={!mine} aria-pressed={myVote === bid} onClick={() => { dispatch({ t: "vote", planId: plan.id, barId: bid }); toast(`Votaste por ${bar(bid).name}`); }}>
                <BarCover b={bar(bid)} /><span className="sp-grow"><strong>{bar(bid).name}</strong><span className="sp-sm sp-muted">{bar(bid).zone} · {votes(bid)} {votes(bid) === 1 ? "voto" : "votos"}</span></span>
                <span className="sp-vote-mark">{myVote === bid ? "Tu voto" : bid === lead && votes(bid) > 0 ? "Va ganando" : ""}</span>
                <i className="sp-vote-fill" style={{ width: `${(votes(bid) / total) * 100}%` }} />
              </button>
              <button className="sp-btn sp-btn-ghost sp-btn-sm" onClick={() => go("bar", bid)}>Ver</button>
            </li>
          );
        })}
      </ul>
      <h2 className="sp-h2 sp-pad-x">Drinks de la salida</h2>
      <div className="sp-card sp-pad sp-stack" style={{ margin: "0 16px" }}>
        <p className="sp-muted sp-xs">Bebidas registradas y vinculadas a esta salida. Cada persona decide si muestra su contador.</p>
        <ul className="sp-list sp-list-tight">
          {Object.keys(plan.invited).map((uid) => {
            const u = state.users[uid];
            const visible = uid === state.me || u.shareCounter;
            const t = totalsFor(state, uid, { planId: plan.id });
            return <li key={uid} className="sp-row sp-sm"><PersonAvatar id={uid} size={28} /><span className="sp-grow">{uid === state.me ? "Vos" : first(uid)}</span>{visible ? <strong>{t.total === 1 ? "1 drink registrado" : `${t.total} drinks registrados`}</strong> : <span className="sp-muted">Contador privado</span>}</li>;
          })}
        </ul>
        {mine && <button className="sp-btn sp-btn-ghost sp-btn-sm" onClick={() => open({ k: "addDrink", planId: plan.id })}><Plus size={16} aria-hidden="true" />Agregar drink a esta salida</button>}
      </div>
      <h2 className="sp-h2 sp-pad-x">Quién va</h2>
      <ul className="sp-list">
        {Object.entries(plan.invited).map(([uid, st]) => (
          <li key={uid} className="sp-person-row">
            <button className="sp-plain sp-row sp-grow" onClick={() => open({ k: "person", id: uid })}><PersonAvatar id={uid} size={40} /><span className="sp-grow"><strong>{uid === state.me ? "Vos" : person(uid).name}</strong>{uid === plan.host && <span className="sp-muted sp-sm"> · Organiza</span>}</span></button>
            <span className="sp-pill" data-st={st}>{statusLabel[st]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PlanNewScreen({ pre }: { pre?: string }) {
  const { state, dispatch, pop, toast } = useApp();
  const me = state.users[state.me];
  const [title, setTitle] = useState("");
  const [bars, setBars] = useState<string[]>(pre && bar(pre) ? [pre] : []);
  const [date, setDate] = useState("2026-12-05");
  const [time, setTime] = useState("20:00");
  const [guests, setGuests] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const tog = (arr: string[], v: string, max = 99) => (arr.includes(v) ? arr.filter((x) => x !== v) : arr.length < max ? [...arr, v] : arr);
  const options = [...new Set([...me.favorites, ...me.visited])];
  const submit = () => {
    if (!title.trim()) return setErr("Poné un nombre a la salida.");
    if (!bars.length) return setErr("Elegí al menos un bar candidato.");
    if (!guests.length) return setErr("Invitá al menos a una persona.");
    setErr("");
    dispatch({ t: "createPlan", title, barOptions: bars, when: `${date}T${time}`, note, invited: guests });
    toast(`«${title.trim()}» creada · +30 XP`);
    pop();
  };
  return (
    <div className="sp-screen">
      <ScreenHeader title="Nueva salida" onBack={pop} />
      <form className="sp-form sp-pad" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
        <div className="sp-field"><label htmlFor="pn-t">Nombre</label><input id="pn-t" className="sp-input" value={title} maxLength={50} onChange={(e) => setTitle(e.target.value)} placeholder="Viernes en Tamarindo" /></div>
        <fieldset className="sp-field"><legend>Bares candidatos <span className="sp-muted">(hasta 4, se vota entre ellos)</span></legend>
          <div className="sp-chips">{options.map((id) => <button type="button" key={id} className="sp-tag" data-on={bars.includes(id)} aria-pressed={bars.includes(id)} onClick={() => setBars(tog(bars, id, 4))}>{bar(id).name}</button>)}</div>
          {options.length === 0 && <p className="sp-muted sp-sm">Desbloqueá bares primero para proponerlos.</p>}
        </fieldset>
        <div className="sp-two">
          <div className="sp-field"><label htmlFor="pn-d">Fecha</label><input id="pn-d" className="sp-input" type="date" value={date} min="2026-12-01" onChange={(e) => setDate(e.target.value)} /></div>
          <div className="sp-field"><label htmlFor="pn-h">Hora</label><input id="pn-h" className="sp-input" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></div>
        </div>
        <fieldset className="sp-field"><legend>Invitar amigos</legend>
          {me.friends.length === 0 ? <p className="sp-muted sp-sm">Todavía no tenés amigos para invitar.</p> : <ul className="sp-list sp-list-tight">{me.friends.map((f) => (
            <li key={f}><label className="sp-check"><input type="checkbox" checked={guests.includes(f)} onChange={() => setGuests(tog(guests, f))} /><PersonAvatar id={f} size={34} /><span>{person(f).name}</span></label></li>
          ))}</ul>}
        </fieldset>
        <div className="sp-field"><label htmlFor="pn-n">Mensaje (opcional)</label><input id="pn-n" className="sp-input" value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} placeholder="¿Algo que deban saber?" /></div>
        {err && <p className="sp-err" role="alert">{err}</p>}
        <button className="sp-btn sp-btn-lg" type="submit">Crear y enviar invitaciones</button>
      </form>
    </div>
  );
}
