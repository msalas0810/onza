/* eslint-disable @next/next/no-img-element */
"use client";
import { Beer, Camera, CupSoda, Droplet, FlaskConical, GlassWater, History, Martini, Pencil, Plus, Share2, Trash2, Undo2, Users, Wine, Check, EyeOff, MapPin } from "lucide-react";
import { useState, type ReactNode } from "react";
import { OnzaLogo } from "@/components/ui/brand";
import { Avatar } from "./avatar";
import { useApp } from "./app-context";
import { BARS, PRODUCTS, bar, person } from "./data";
import { DRINK_KINDS, MAX_QTY, dateStr, daysAgo, duplicateCandidates, fmtDay, historyByDay, isFuture, kindLabel, latestLog, logsOf, photoUrl, timeOf, totalsFor, type DrinkKind, type DrinkLog, type ShareShow } from "./drinks";
import { levelFor, stageOf } from "./store";
import { Empty, PersonAvatar, ScreenHeader, Seg, Sheet } from "./ui";

const first = (id: string) => person(id).name.split(" ")[0];
const plural = (n: number) => `${n} ${n === 1 ? "drink registrado" : "drinks registrados"}`;
export const KIND_ICON: Record<DrinkKind, ReactNode> = { beer: <Beer size={18} />, wine: <Wine size={18} />, cocktail: <Martini size={18} />, shot: <FlaskConical size={18} />, spirit: <Droplet size={18} />, zero: <GlassWater size={18} />, other: <CupSoda size={18} /> };
const PHOTOS = [...new Set(PRODUCTS.filter((p) => p.drink !== false).map((p) => p.img))];
const ALL_SHOW: ShareShow = { count: true, drink: true, place: true, photo: true, people: true, avatar: true };

/** Tarjeta visual de «mi noche». Se usa en la vista previa, en el feed, en las historias y para compartir fuera de ONZA. */
export function NightCard({ uid, date = dateStr(), show = ALL_SHOW, people = [], photo, barId, share }: { uid: string; date?: string; show?: ShareShow; people?: string[]; photo?: string; barId?: string; share?: boolean }) {
  const { state } = useApp();
  const u = state.users[uid];
  const t = totalsFor(state, uid, { date });
  const last = latestLog(state, uid, date);
  const place = barId ?? last?.barId ?? u.checkIn?.barId;
  const b = place ? bar(place) : null;
  const today = date === dateStr();
  return (
    <div className="sp-night" data-share={share}>
      <div className="sp-night-top">
        {show.avatar ? <Avatar cfg={u.avatar} mode="bust" size={64} label={`Avatar de ${person(uid).name}`} /> : <span className="sp-night-anon" aria-hidden="true"><EyeOff size={22} /></span>}
        <div className="sp-grow"><strong>{first(uid)}{show.place && b ? ` está en ${b.zone}` : " comparte su noche"}</strong>{show.place && b && <span className="sp-sm block">{b.name}</span>}<span className="sp-xs block">{today ? "Hoy" : fmtDay(date)}</span></div>
      </div>
      {show.count && (
        <div className="sp-night-n"><strong aria-hidden="true">{t.total}</strong><span>{t.total === 0 ? (today ? "Todavía sin drinks registrados" : "Sin drinks registrados") : `${today ? "Hoy lleva" : "Ese día llevó"} ${plural(t.total)}`}</span></div>
      )}
      <div className="sp-night-rows">
        {show.drink && last && <div className="sp-row"><span aria-hidden="true">{KIND_ICON[last.kind]}</span><span>Está tomando {last.name.toLowerCase()}</span></div>}
        {show.people && people.length > 0 && <div className="sp-row"><Users size={16} aria-hidden="true" /><span className="sp-faces">{people.map((p) => <PersonAvatar key={p} id={p} size={26} />)}</span><span>con {people.map(first).join(", ")}</span></div>}
      </div>
      {show.photo && photo && <span className="sp-night-photo"><img src={photoUrl(photo)} alt="Foto de la bebida" /></span>}
      <div className="sp-night-foot"><span>Registro autodeclarado. Tomá con moderación.{share ? " · onza.example" : ""}</span><OnzaLogo size="header" className="sp-night-logo" /></div>
    </div>
  );
}

/** Publicación del feed: se recalcula con los registros actuales de la persona. */
export function DrinksPostBody({ shareId }: { shareId: string }) {
  const { state } = useApp();
  const sh = state.shares.find((x) => x.id === shareId);
  if (!sh) return <p className="sp-muted sp-sm">Esta publicación ya no está disponible.</p>;
  return <NightCard uid={sh.user} date={sh.date} show={sh.show} people={sh.people} photo={sh.photo ?? latestLog(state, sh.user, sh.date)?.photo} barId={sh.barId} />;
}

// ---------------------------------------------------------------------------
function LogRow({ l, mine }: { l: DrinkLog; mine: boolean }) {
  const { state, dispatch, open, toast } = useApp();
  const order = l.orderId ? state.orders.find((o) => o.id === l.orderId) : undefined;
  const dead = l.status === "voided" || l.excluded;
  return (
    <li className="sp-log" data-dead={dead}>
      <span className="sp-log-ic" data-src={l.source} aria-hidden="true">{KIND_ICON[l.kind]}</span>
      <div className="sp-grow">
        <p className="sp-row sp-wrap"><strong>{l.qty} × {l.name}</strong>
          <span className="sp-pill" data-st={l.source === "order" ? "going" : undefined}>{l.source === "order" ? "Pedido ONZA" : "Agregado por mí"}</span>
          {l.status === "voided" && <span className="sp-pill sp-pill-warn">Anulado por devolución</span>}{l.excluded && l.status === "active" && <span className="sp-pill">No lo tomé yo</span>}</p>
        <p className="sp-muted sp-xs">{kindLabel(l.kind)} · {timeOf(l.at)}{l.barId ? ` · ${bar(l.barId).name}` : ""}{l.companions.length ? ` · con ${l.companions.map(first).join(", ")}` : ""}</p>
        {l.note && <p className="sp-xs sp-quote">“{l.note}”</p>}
        {mine && l.source === "manual" && <div className="sp-row sp-wrap"><button className="sp-btn sp-btn-ghost sp-btn-sm" onClick={() => open({ k: "addDrink", editId: l.id })}><Pencil size={14} aria-hidden="true" />Editar</button><button className="sp-btn sp-btn-ghost sp-btn-sm sp-btn-danger" onClick={() => { dispatch({ t: "deleteDrink", id: l.id }); toast("Registro eliminado", "info"); }}><Trash2 size={14} aria-hidden="true" />Eliminar</button></div>}
        {mine && l.source === "order" && l.status === "active" && (
          <div className="sp-row sp-wrap"><button className="sp-btn sp-btn-ghost sp-btn-sm" aria-pressed={!!l.excluded} onClick={() => dispatch({ t: "excludeLog", id: l.id })}>{l.excluded ? "Volver a contar" : "No lo tomé yo"}</button>
            {order?.status === "paid" && <button className="sp-btn sp-btn-ghost sp-btn-sm" onClick={() => { dispatch({ t: "cancelOrder", orderId: order.id }); toast("Devolución simulada: el pedido y sus registros se anularon una sola vez", "info"); }}><Undo2 size={14} aria-hidden="true" />Simular devolución</button>}</div>
        )}
      </div>
      {l.photo && <span className="sp-log-ph"><img src={photoUrl(l.photo)} alt="" /></span>}
    </li>
  );
}

export function DrinksScreen() {
  const { state, dispatch, pop, open, go, toast } = useApp();
  const [tab, setTab] = useState<"night" | "history">("night");
  const [src, setSrc] = useState<"all" | "order" | "manual">("all");
  const me = state.users[state.me];
  const today = dateStr();
  const t = totalsFor(state, state.me, { date: today });
  const tonight = logsOf(state, state.me).filter((l) => l.at.startsWith(today)).sort((a, b) => b.at.localeCompare(a.at));
  const here = me.checkIn?.barId;
  const friendsHere = here ? me.friends.filter((f) => state.users[f].checkIn?.barId === here && state.users[f].visible) : [];
  const days = historyByDay(state, state.me).map((d) => ({ ...d, logs: d.logs.filter((l) => src === "all" || l.source === src) })).filter((d) => d.logs.length);
  const stage = stageOf(levelFor(me));
  return (
    <div className="sp-screen">
      <ScreenHeader title="Mis drinks" sub="Tu registro personal" onBack={pop} right={<button className="sp-btn sp-btn-sm" onClick={() => open({ k: "addDrink" })}><Plus size={16} aria-hidden="true" />Agregar drink</button>} />
      <div className="sp-pad-x"><Seg<"night" | "history"> label="Mis drinks" value={tab} onChange={setTab} items={[{ id: "night", label: "Mi noche" }, { id: "history", label: "Mi historial" }]} /></div>
      {tab === "night" ? (
        <div className="sp-pad sp-stack">
          <section className="sp-mynight" aria-label="Mi noche">
            <div className="sp-mynight-av"><Avatar cfg={me.avatar} size={150} stage={stage} label="Tu avatar" className="sp-live" /><span className="sp-mynight-badge" aria-hidden="true">{t.total}</span></div>
            <div className="sp-mynight-t">
              <p className="sp-xs sp-muted sp-caps">Mi noche</p>
              <p className="sp-mynight-n" aria-live="polite"><strong>{t.total}</strong> <span>{t.total === 1 ? "drink" : "drinks"}</span></p>
              <p className="sp-sm">{t.order} {t.order === 1 ? "pedido" : "pedidos"} mediante ONZA</p>
              <p className="sp-sm">{t.manual} agregado{t.manual === 1 ? "" : "s"} manualmente</p>
              <p className="sp-xs sp-muted">{t.alcohol} con alcohol · {t.zero} sin alcohol{t.other ? ` · ${t.other} otras` : ""}</p>
            </div>
          </section>
          <p className="sp-muted sp-xs">Bebidas <strong>registradas</strong>: los pedidos no confirman que se hayan consumido y los registros manuales son autodeclarados. No es una medición verificada.</p>
          <div className="sp-stack">
            <button className="sp-btn sp-btn-lg sp-btn-add" onClick={() => open({ k: "addDrink" })}><Plus size={20} aria-hidden="true" />Agregar drink</button>
            <div className="sp-two"><button className="sp-btn sp-btn-ghost" onClick={() => open({ k: "shareNight" })}><Share2 size={16} aria-hidden="true" />Compartir mi noche</button><button className="sp-btn sp-btn-ghost" onClick={() => setTab("history")}><History size={16} aria-hidden="true" />Ver historial</button></div>
          </div>
          <div className="sp-grid3 sp-card sp-pad">
            <div className="sp-stat"><strong>{t.bars.length}</strong><span className="sp-xs sp-muted">Establecimientos</span></div>
            <div className="sp-stat"><strong>{friendsHere.length}</strong><span className="sp-xs sp-muted">Amigos presentes</span></div>
            <div className="sp-stat"><strong>{tonight.filter((l) => l.status === "active" && !l.excluded).length}</strong><span className="sp-xs sp-muted">Registros</span></div>
          </div>
          {(t.bars.length > 0 || friendsHere.length > 0) && (
            <div className="sp-row sp-wrap">{t.bars.map((b) => <button key={b} className="sp-tag" onClick={() => go("bar", b)}><MapPin size={12} aria-hidden="true" /> {bar(b).name}</button>)}{friendsHere.length > 0 && <span className="sp-faces">{friendsHere.map((f) => <PersonAvatar key={f} id={f} size={30} />)}</span>}</div>
          )}
          <label className="sp-switch-row sp-card sp-pad"><input type="checkbox" checked={me.shareCounter} onChange={(e) => { dispatch({ t: "setShareCounter", v: e.target.checked }); toast(e.target.checked ? "Tus amigos pueden ver tu contador de hoy" : "Tu contador es privado", "info"); }} />
            <span className="sp-grow"><strong>Mostrar mi contador a mis amigos</strong><span className="sp-muted sp-sm block">Solo amigos, solo el total de hoy. Apagado, únicamente se ve lo que vos publiques.</span></span></label>
          <h2 className="sp-h2">Registros de hoy</h2>
          {tonight.length === 0 ? <Empty icon={<Beer size={28} />} title="Todavía no registraste drinks hoy" text="Se suman solos cuando pedís con ONZA, o agregalos vos aunque hayas pagado afuera." action={<button className="sp-btn" onClick={() => open({ k: "addDrink" })}>Agregar drink</button>} /> : (
            <ul className="sp-list">{tonight.map((l) => <LogRow key={l.id} l={l} mine />)}</ul>
          )}
          <p className="sp-muted sp-xs">El contador personal no entra en ningún ranking y no genera XP, monedas ni cashback.</p>
        </div>
      ) : (
        <div className="sp-pad sp-stack">
          <Seg<"all" | "order" | "manual"> label="Origen" value={src} onChange={setSrc} items={[{ id: "all", label: "Todos" }, { id: "order", label: "Pedido ONZA" }, { id: "manual", label: "Agregados por mí" }]} />
          {days.length === 0 ? <Empty icon={<History size={28} />} title="Sin historial todavía" text="Tus drinks registrados, de ONZA o agregados por vos, aparecen acá por fecha." action={<button className="sp-btn" onClick={() => open({ k: "addDrink" })}>Agregar drink</button>} /> : days.map((d) => (
            <section key={d.date} className="sp-day" aria-label={fmtDay(d.date)}>
              <div className="sp-day-h"><PersonAvatar id={state.me} size={36} /><div className="sp-grow"><strong>{fmtDay(d.date)}</strong><span className="sp-muted sp-xs block">{d.totals.bars.length ? d.totals.bars.map((b) => bar(b).name).join(" · ") : "Sin establecimiento"}</span></div><span className="sp-pill sp-pill-violet">{plural(d.totals.total)}</span></div>
              <ul className="sp-list">{d.logs.map((l) => <LogRow key={l.id} l={l} mine />)}</ul>
            </section>
          ))}
          <p className="sp-muted sp-xs">Tu avatar y tu nivel se ven igual en cada día: el historial es tuyo y no suma puntos por cantidad.</p>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
export function AddDrinkSheet({ editId, planId: initialPlan, onClose }: { editId?: string; planId?: string; onClose: () => void }) {
  const { state, dispatch, toast } = useApp();
  const me = state.users[state.me];
  const editing = editId ? state.drinks.find((l) => l.id === editId && l.user === state.me && l.source === "manual") : undefined;
  const [kind, setKind] = useState<DrinkKind>(editing?.kind ?? "beer");
  const [qty, setQty] = useState(String(editing?.qty ?? 1));
  const [barId, setBarId] = useState(editing?.barId ?? "");
  const [date, setDate] = useState(editing?.at.slice(0, 10) ?? dateStr());
  const [time, setTime] = useState(editing?.at.slice(11) ?? new Date().toTimeString().slice(0, 5));
  const [name, setName] = useState(editing?.name && editing.name !== kindLabel(editing.kind) ? editing.name : "");
  const [note, setNote] = useState(editing?.note ?? "");
  const [photo, setPhoto] = useState(editing?.photo ?? "");
  const [planId, setPlanId] = useState(editing?.planId ?? initialPlan ?? "");
  const [people, setPeople] = useState<string[]>(editing?.companions ?? []);
  const [err, setErr] = useState("");
  const [dup, setDup] = useState(false);
  const plans = state.plans.filter((p) => state.me in p.invited);
  const n = Number(qty);
  const at = `${date}T${time}`;
  const save = (skipDup = false) => {
    if (!Number.isInteger(n) || n < 1) return setErr("Poné una cantidad entera de 1 o más.");
    if (n > MAX_QTY) return setErr(`El máximo técnico por registro es ${MAX_QTY}. Podés crear más registros.`);
    if (!date || !time || Number.isNaN(Date.parse(at))) return setErr("Elegí una fecha y una hora válidas.");
    if (isFuture(at)) return setErr("No se pueden registrar drinks en una fecha futura.");
    if (!editing && !skipDup && duplicateCandidates(state, state.me, { kind, at, barId: barId || undefined }).length) { setErr(""); return setDup(true); }
    setErr("");
    const payload = { kind, qty: n, at, barId: barId || undefined, name, note, photo: photo || undefined, planId: planId || undefined, companions: people };
    if (editing) dispatch({ t: "editDrink", id: editing.id, patch: payload });
    else dispatch({ t: "addDrink", ...payload });
    toast(editing ? "Registro actualizado" : `${plural(n)} agregado${n === 1 ? "" : "s"}`);
    onClose();
  };
  const tog = (id: string) => setPeople((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < 5 ? [...p, id] : p));
  const cands = dup ? duplicateCandidates(state, state.me, { kind, at, barId: barId || undefined }) : [];
  return (
    <Sheet open onClose={onClose} title={editing ? "Editar drink" : "Agregar drink"} tall>
      <form className="sp-form" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
        <p className="sp-muted sp-sm">Sin comprobante ni pago en ONZA: sirve para lo que tomaste en la barra, en efectivo, invitado por un amigo, en otro bar o antes de usar ONZA.</p>
        <fieldset className="sp-field"><legend>Tipo de bebida</legend>
          <div className="sp-kinds" role="group">{DRINK_KINDS.map((k) => <button type="button" key={k.id} className="sp-kind-b" data-on={kind === k.id} aria-pressed={kind === k.id} onClick={() => setKind(k.id)}><span aria-hidden="true">{KIND_ICON[k.id]}</span>{k.label}</button>)}</div></fieldset>
        <div className="sp-field"><label htmlFor="dr-q">Cantidad</label>
          <div className="sp-row"><button type="button" className="sp-icon-btn sp-qbtn" aria-label="Una menos" onClick={() => setQty(String(Math.max(1, (Number.isFinite(n) ? n : 1) - 1)))}>−</button>
            <input id="dr-q" className="sp-input sp-q" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/[^\d]/g, ""))} />
            <button type="button" className="sp-icon-btn sp-qbtn" aria-label="Una más" onClick={() => setQty(String(Math.min(MAX_QTY, (Number.isFinite(n) ? n : 0) + 1)))}>+</button></div>
          <span className="sp-xs sp-muted">Sin límite comercial: registrá la cantidad que corresponda.</span></div>
        <div className="sp-field"><label htmlFor="dr-n">Nombre de la bebida (opcional)</label><input id="dr-n" className="sp-input" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej: Gin tonic" /></div>
        <div className="sp-field"><label htmlFor="dr-b">Establecimiento (opcional)</label>
          <select id="dr-b" className="sp-input" value={barId} onChange={(e) => setBarId(e.target.value)}><option value="">Sin establecimiento / otro lugar</option>{BARS.map((b) => <option key={b.id} value={b.id}>{b.name} · {b.zone}</option>)}</select></div>
        <div className="sp-two">
          <div className="sp-field"><label htmlFor="dr-d">Fecha</label><input id="dr-d" className="sp-input" type="date" max={dateStr()} value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div className="sp-field"><label htmlFor="dr-t">Hora</label><input id="dr-t" className="sp-input" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></div>
        </div>
        <div className="sp-row sp-wrap"><button type="button" className="sp-tag" onClick={() => setDate(dateStr())}>Hoy</button><button type="button" className="sp-tag" onClick={() => setDate(daysAgo(1))}>Ayer</button><button type="button" className="sp-tag" onClick={() => setDate(daysAgo(7))}>Hace una semana</button></div>
        {plans.length > 0 && <div className="sp-field"><label htmlFor="dr-p">Salida (opcional)</label><select id="dr-p" className="sp-input" value={planId} onChange={(e) => setPlanId(e.target.value)}><option value="">Ninguna</option>{plans.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select></div>}
        {me.friends.length > 0 && <fieldset className="sp-field"><legend>Con quién estabas (opcional)</legend><div className="sp-chips">{me.friends.map((f) => <button type="button" key={f} className="sp-tag" data-on={people.includes(f)} aria-pressed={people.includes(f)} onClick={() => tog(f)}>{first(f)}</button>)}</div></fieldset>}
        <fieldset className="sp-field"><legend>Foto (opcional)</legend>
          <div className="sp-pick" role="group"><button type="button" className="sp-pick-b" data-on={!photo} aria-pressed={!photo} onClick={() => setPhoto("")}><Camera size={22} aria-hidden="true" /><span>Sin foto</span></button>
            {PHOTOS.map((p) => <button type="button" key={p} className="sp-pick-b" data-on={photo === p} aria-pressed={photo === p} onClick={() => setPhoto(p)}><span className="sp-drink" style={{ width: 44, height: 44 }}><img src={photoUrl(p)} alt={`Foto de ${p}`} width={44} height={44} /></span></button>)}</div>
          <span className="sp-xs sp-muted">La maqueta no usa la cámara: elegí una ilustración.</span></fieldset>
        <div className="sp-field"><label htmlFor="dr-o">Nota (opcional)</label><input id="dr-o" className="sp-input" maxLength={80} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej: lo invitó un amigo" /></div>
        {dup && (
          <div className="sp-note sp-stack" role="alert"><p><strong>¿Es el mismo pedido?</strong> Ya tenés {cands.reduce((a, l) => a + l.qty, 0)} de este tipo registrados por un pedido ONZA ese día{cands[0]?.barId ? ` en ${bar(cands[0].barId).name}` : ""}.</p>
            <div className="sp-two"><button type="button" className="sp-btn sp-btn-ghost" onClick={() => { dispatch({ t: "addDrink", kind, qty: n, at, sameOrder: true }); toast("Ya estaba contado: no se sumó otra vez", "info"); onClose(); }}>Sí, ya está contado</button><button type="button" className="sp-btn" onClick={() => save(true)}>No, es otra bebida</button></div></div>
        )}
        {err && <p className="sp-err" role="alert">{err}</p>}
        <button className="sp-btn sp-btn-lg" type="submit">{editing ? "Guardar cambios" : "Guardar registro"}</button>
        {editing && <button type="button" className="sp-btn sp-btn-ghost sp-btn-danger" onClick={() => { dispatch({ t: "deleteDrink", id: editing.id }); toast("Registro eliminado", "info"); onClose(); }}><Trash2 size={16} aria-hidden="true" />Eliminar registro</button>}
      </form>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
type As = "story" | "feed" | "card";
export function ShareNightSheet({ onClose }: { onClose: () => void }) {
  const { state, dispatch, toast } = useApp();
  const me = state.users[state.me];
  const today = dateStr();
  const last = latestLog(state, state.me, today);
  const t = totalsFor(state, state.me, { date: today });
  const [as, setAs] = useState<As>("feed");
  const [show, setShow] = useState<ShareShow>(ALL_SHOW);
  const [people, setPeople] = useState<string[]>(last?.companions ?? []);
  const [photo, setPhoto] = useState(last?.photo ?? "");
  const [barId, setBarId] = useState(last?.barId ?? me.checkIn?.barId ?? "");
  const toggle = (k: keyof ShareShow) => setShow((s) => ({ ...s, [k]: !s[k] }));
  const LABEL: Record<keyof ShareShow, string> = { count: "Cuántos drinks llevo", drink: "Qué estoy tomando", place: "Dónde estoy", photo: "Una fotografía", people: "Con quién estoy", avatar: "Mi avatar actual" };
  const text = `${first(state.me)} ${show.place && barId ? `está en ${bar(barId).name}. ` : ""}${show.count ? `Hoy lleva ${plural(t.total)}. ` : ""}${show.drink && last ? `Está tomando ${last.name.toLowerCase()}. ` : ""}${show.people && people.length ? `Con ${people.map(first).join(", ")}. ` : ""}#ONZA`;
  const go = () => {
    if (as === "card") {
      const nav = typeof navigator !== "undefined" ? navigator : undefined;
      if (nav?.share) void nav.share({ title: "Mi noche en ONZA", text }).catch(() => undefined);
      else { try { void nav?.clipboard?.writeText(text); } catch { /* sin portapapeles */ } }
      toast("Tarjeta lista para compartir (texto copiado, simulado)", "info");
      return;
    }
    dispatch({ t: "shareNight", as, show, people, photo: photo || undefined, barId: barId || undefined });
    toast(as === "feed" ? "Publicado en el feed de tus amigos" : "Publicado como Drink Story");
    onClose();
  };
  return (
    <Sheet open onClose={onClose} title="Compartir mi noche" tall>
      {t.total === 0 ? <Empty icon={<Share2 size={26} />} title="Todavía no tenés drinks registrados hoy" text="Agregá un drink para poder compartir tu noche." /> : (
        <div className="sp-stack">
          <Seg<As> label="Compartir como" value={as} onChange={setAs} items={[{ id: "story", label: "Drink Story" }, { id: "feed", label: "Feed" }, { id: "card", label: "Tarjeta" }]} />
          <fieldset className="sp-field"><legend>Qué querés mostrar</legend>
            <ul className="sp-list sp-list-tight">{(Object.keys(LABEL) as (keyof ShareShow)[]).map((k) => <li key={k}><label className="sp-check"><input type="checkbox" checked={show[k]} onChange={() => toggle(k)} /><span>{LABEL[k]}</span></label></li>)}</ul></fieldset>
          <div className="sp-field"><label htmlFor="sn-b">Lugar</label><select id="sn-b" className="sp-input" value={barId} onChange={(e) => setBarId(e.target.value)}><option value="">Sin lugar</option>{BARS.map((b) => <option key={b.id} value={b.id}>{b.name} · {b.zone}</option>)}</select></div>
          {me.friends.length > 0 && <fieldset className="sp-field"><legend>Con quién estás</legend><div className="sp-chips">{me.friends.map((f) => <button type="button" key={f} className="sp-tag" data-on={people.includes(f)} aria-pressed={people.includes(f)} onClick={() => setPeople((p) => (p.includes(f) ? p.filter((x) => x !== f) : p.length < 5 ? [...p, f] : p))}>{first(f)}</button>)}</div></fieldset>}
          <fieldset className="sp-field"><legend>Foto</legend><div className="sp-pick" role="group"><button type="button" className="sp-pick-b" data-on={!photo} aria-pressed={!photo} onClick={() => setPhoto("")}><Camera size={22} aria-hidden="true" /><span>Sin foto</span></button>{PHOTOS.map((p) => <button type="button" key={p} className="sp-pick-b" data-on={photo === p} aria-pressed={photo === p} onClick={() => setPhoto(p)}><span className="sp-drink" style={{ width: 44, height: 44 }}><img src={photoUrl(p)} alt={`Foto de ${p}`} width={44} height={44} /></span></button>)}</div></fieldset>
          <h3 className="sp-h3">Vista previa</h3>
          <NightCard uid={state.me} show={show} people={people} photo={photo || undefined} barId={barId || undefined} share={as === "card"} />
          <p className="sp-muted sp-xs">Se publica el total registrado de hoy. Tus amigos lo ven actualizado cuando agregás más.</p>
          <button className="sp-btn sp-btn-lg" onClick={go}><Check size={18} aria-hidden="true" />{as === "card" ? "Compartir tarjeta" : as === "story" ? "Publicar Drink Story" : "Publicar en el feed"}</button>
        </div>
      )}
    </Sheet>
  );
}
