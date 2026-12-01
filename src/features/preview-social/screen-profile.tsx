"use client";
import { Award, Ban, ChevronRight, Lock, Palette, Play, RotateCcw, Shirt, ShoppingBag, Shuffle, Sparkles, Users, Wallet, Wine, Check, Eye, Gift as GiftIcon, Glasses, Footprints, Gem, Zap, Crown, UserPlus, UserCheck, ArrowRight, Loader2 } from "lucide-react"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { Avatar } from "./avatar"
import { useApp } from "./app-context"
import { EDITOR_GROUPS, PARTS, SLOT_LABEL, isUsable, itemKey, type AvatarConfig, type PartOption, type Slot } from "./avatar-parts"
import { ACHIEVEMENTS, PACKS, bar, person } from "./data"
import { cashbackTotal, levelFor, mutualFriends, stageOf, STAGES, xpAt, presentAt } from "./store"
import { ACH_ICON } from "./screen-gift"
import { Chip, CoinGlyph, Empty, Meter, PersonAvatar, ScreenHeader, Seg, money, num } from "./ui"

const first = (id: string) => person(id).name.split(" ")[0];

export function ProfileScreen() {
  const { state, go, open, dispatch, toast } = useApp();
  const me = state.users[state.me];
  const p = person(state.me);
  const lvl = levelFor(me);
  const stage = stageOf(lvl);
  const base = xpAt(lvl), next = xpAt(lvl + 1);
  const rows: { icon: ReactNode; label: string; sub: string; on: () => void }[] = [
    { icon: <Wine size={20} />, label: "Mis drinks", sub: "Tu contador, historial y cómo compartirlo", on: () => go("drinks") },
    { icon: <Wallet size={20} />, label: "Saldos y movimientos", sub: "Cashback, Avatar Coins y XP", on: () => go("wallet") },
    { icon: <GiftIcon size={20} />, label: "Tragos", sub: `${state.gifts.filter((g) => g.to === state.me && g.status === "pending").length} por responder`, on: () => go("gifts") },
    { icon: <Award size={20} />, label: "Logros", sub: `${me.achievements.length} de ${ACHIEVEMENTS.length}`, on: () => go("achievements") },
    { icon: <Eye size={20} />, label: "Privacidad y presencia", sub: me.visible ? "Visible en bares" : "Presencia oculta", on: () => go("privacy") },
    { icon: <Users size={20} />, label: "Cambiar de usuario (demo)", sub: "Probá regalos y rankings desde otra cuenta", on: () => open({ k: "switch" }) },
  ];
  return (
    <div className="sp-screen sp-screen-flush">
      <div className="sp-prof-hero">
        <div className="sp-prof-stage"><Avatar cfg={me.avatar} size={250} stage={stage} label={`Tu avatar, ${p.name}`} className="sp-live" /></div>
        <div className="sp-prof-t"><h1 className="sp-h1">{p.name}</h1><p className="sp-muted">@{p.handle}</p>
          <p className="sp-row sp-center sp-wrap"><span className="sp-pill sp-pill-violet">Nivel {lvl}</span><span className="sp-pill">{STAGES[stage].name}</span></p></div>
        <div className="sp-pad-x sp-xp"><Meter value={me.xp.all - base} max={next - base} label="Progreso al siguiente nivel" /><p className="sp-xs sp-muted">{num(me.xp.all)} XP · faltan {num(next - me.xp.all)} para el nivel {lvl + 1}</p></div>
      </div>
      <div className="sp-pad sp-stack">
        <div className="sp-three"><button className="sp-qa" onClick={() => go("editor")}><Palette size={22} aria-hidden="true" /><span>Editar avatar</span></button><button className="sp-qa" onClick={() => go("evolution")}><Sparkles size={22} aria-hidden="true" /><span>Evolución</span></button><button className="sp-qa" onClick={() => go("shop")}><ShoppingBag size={22} aria-hidden="true" /><span>Tienda</span></button></div>
        <button className="sp-wallet-strip sp-wallet-in" onClick={() => go("wallet")} aria-label="Ver saldos"><Chip kind="xp" value={`${num(me.xp.all)} XP`} /><Chip kind="coins" value={num(me.coins)} /><Chip kind="cashback" value={`${num(cashbackTotal(me))} pts`} /></button>
        <div className="sp-grid3 sp-card sp-pad"><div className="sp-stat"><strong>{me.visited.length}</strong><span className="sp-xs sp-muted">Bares</span></div><div className="sp-stat"><strong>{me.friends.length}</strong><span className="sp-xs sp-muted">Amigos</span></div><div className="sp-stat"><strong>{me.achievements.length}</strong><span className="sp-xs sp-muted">Logros</span></div></div>
        <ul className="sp-list">{rows.map((r) => <li key={r.label}><button className="sp-menu-row" onClick={r.on}><span className="sp-notif-ic" aria-hidden="true">{r.icon}</span><span className="sp-grow"><strong>{r.label}</strong><span className="sp-muted sp-sm block">{r.sub}</span></span><ChevronRight size={18} aria-hidden="true" /></button></li>)}</ul>
        <button className="sp-btn sp-btn-ghost" onClick={() => { dispatch({ t: "reset" }); toast("Demo reiniciada con los datos originales", "info"); }}><RotateCcw size={16} aria-hidden="true" />Reiniciar datos de la demo</button>
      </div>
    </div>
  );
}

export function UserScreen({ id }: { id: string }) {
  const { state, dispatch, pop, go, open, toast } = useApp();
  if (!state.users[id]) return <div className="sp-screen"><ScreenHeader title="Perfil" onBack={pop} /><Empty icon={<Users size={28} />} title="Perfil no disponible" text="Esta persona no existe." /></div>;
  const u = state.users[id], me = state.users[state.me], p = person(id);
  const lvl = levelFor(u);
  const friend = me.friends.includes(id);
  const sent = state.requests.some((r) => r.status === "pending" && r.from === state.me && r.to === id);
  const mutual = mutualFriends(state, state.me, id);
  const here = u.checkIn && u.visible ? u.checkIn.barId : undefined;
  return (
    <div className="sp-screen sp-screen-flush">
      <ScreenHeader title={p.name} sub={`@${p.handle}`} onBack={pop} />
      <div className="sp-prof-hero sp-prof-hero-s"><div className="sp-prof-stage"><Avatar cfg={u.avatar} size={210} stage={stageOf(lvl)} label={`Avatar de ${p.name}`} className="sp-live" /></div>
        <p className="sp-row sp-center sp-wrap"><span className="sp-pill sp-pill-violet">Nivel {lvl}</span><span className="sp-pill">{STAGES[stageOf(lvl)].name}</span>{here && <span className="sp-pill sp-pill-ok">En {bar(here).name}</span>}</p><p className="sp-pad-x sp-center-t">{p.bio}</p></div>
      <div className="sp-pad sp-stack">
        {id !== state.me && <div className="sp-two">
          {friend ? <span className="sp-btn sp-btn-ghost"><UserCheck size={16} aria-hidden="true" />Amigos</span> : <button className="sp-btn" disabled={sent || me.blocked.includes(id)} onClick={() => { dispatch({ t: "friendRequest", to: id }); toast(`Solicitud enviada a ${first(id)}`); }}><UserPlus size={16} aria-hidden="true" />{sent ? "Solicitud enviada" : "Agregar amigo"}</button>}
          <button className="sp-btn sp-btn-ghost" disabled={!here} onClick={() => open({ k: "gift", to: id, barId: here! })}><Wine size={16} aria-hidden="true" />Enviar un trago</button>
        </div>}
        {id !== state.me && <p className="sp-muted sp-sm">{mutual.length} {mutual.length === 1 ? "amigo en común" : "amigos en común"}{mutual.length ? `: ${mutual.map(first).join(", ")}` : ""}</p>}
        <div className="sp-grid3 sp-card sp-pad"><div className="sp-stat"><strong>{u.visited.length}</strong><span className="sp-xs sp-muted">Bares</span></div><div className="sp-stat"><strong>{u.friends.length}</strong><span className="sp-xs sp-muted">Amigos</span></div><div className="sp-stat"><strong>{u.achievements.length}</strong><span className="sp-xs sp-muted">Logros</span></div></div>
        <section><h2 className="sp-h2">Logros</h2><div className="sp-ach-row">{ACHIEVEMENTS.filter((a) => u.achievements.includes(a.id)).map((a) => <span key={a.id} className="sp-ach"><span aria-hidden="true">{ACH_ICON[a.icon]}</span>{a.name}</span>)}{u.achievements.length === 0 && <span className="sp-muted sp-sm">Sin logros todavía</span>}</div></section>
        <section><h2 className="sp-h2">Bares desbloqueados</h2>{u.visited.length === 0 ? <p className="sp-muted sp-sm">Ninguno todavía.</p> : <div className="sp-chips">{u.visited.map((b) => <button key={b} className="sp-tag" onClick={() => go("bar", b)}>{bar(b).name}</button>)}</div>}</section>
        {id !== state.me && <button className="sp-btn sp-btn-ghost sp-btn-danger" onClick={() => { dispatch({ t: me.blocked.includes(id) ? "unblock" : "block", id }); toast(me.blocked.includes(id) ? "Desbloqueado" : "Bloqueado", "info"); }}><Ban size={16} aria-hidden="true" />{me.blocked.includes(id) ? "Desbloquear" : "Bloquear"}</button>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
const THUMB_SLOTS: Slot[] = ["hairStyle", "expression", "facial", "glasses", "hat", "accessory", "top", "frame"];
const RARITY_TONE: Record<string, string> = { común: "c", "poco común": "p", raro: "r", épico: "e", legendario: "l" };

function OptionButton({ slot, o, cfg, owned, level, onPick }: { slot: Slot; o: PartOption; cfg: AvatarConfig; owned: string[]; level: number; onPick: (locked: string | null) => void }) {
  const on = cfg[slot] === o.id;
  const usable = isUsable(slot, o.id, owned);
  const lockedByLevel = !!o.unlockLevel && level < o.unlockLevel && !usable;
  const note = usable ? null : lockedByLevel ? `Se desbloquea en el nivel ${o.unlockLevel}` : `${o.label}: se compra en la tienda por ${num(o.price ?? 0)} monedas`;
  if (o.color) return <button className="sp-swatch" style={{ background: o.color }} data-on={on} aria-pressed={on} aria-label={o.label} title={o.label} onClick={() => onPick(null)}>{on && <Check size={16} aria-hidden="true" />}</button>;
  const thumb = THUMB_SLOTS.includes(slot);
  return (
    <button className="sp-opt" data-on={on} data-lock={!usable} aria-pressed={on} onClick={() => onPick(note)} aria-label={`${o.label}${!usable ? ", bloqueado" : ""}`}>
      {thumb && <Avatar cfg={{ ...cfg, [slot]: o.id }} mode="bust" size={58} label="" className="sp-opt-av" />}
      <span className="sp-opt-l">{o.label}</span>
      {!usable && <span className="sp-opt-lock"><Lock size={11} aria-hidden="true" />{lockedByLevel ? `Nv ${o.unlockLevel}` : num(o.price ?? 0)}</span>}
    </button>
  );
}

export function EditorScreen() {
  const { state, dispatch, pop, go, toast } = useApp();
  const me = state.users[state.me];
  const cfg = me.avatar;
  const [group, setGroup] = useState(EDITOR_GROUPS[0].id);
  const [note, setNote] = useState<string | null>(null);
  const g = EDITOR_GROUPS.find((x) => x.id === group)!;
  const lvl = levelFor(me);
  const pick = (slot: Slot, id: string, locked: string | null) => {
    if (locked) return setNote(locked);
    setNote(null);
    dispatch({ t: "setPart", slot, id });
  };
  const randomize = () => {
    (["hairStyle", "hairColor", "skin", "eyeColor", "expression", "facial", "glasses", "hat", "top", "topColor", "pants", "pantsColor", "shoes", "build"] as Slot[]).forEach((s) => {
      const usable = PARTS[s].filter((o) => isUsable(s, o.id, me.owned) && !(o.unlockLevel && lvl < o.unlockLevel));
      dispatch({ t: "setPart", slot: s, id: usable[Math.floor(Math.random() * usable.length)].id });
    });
    toast("Look aleatorio aplicado", "info");
  };
  return (
    <div className="sp-screen sp-screen-flush">
      <ScreenHeader title="Editar avatar" sub="Los cambios se ven al instante" onBack={pop} right={<button className="sp-btn sp-btn-sm" onClick={() => { toast("Avatar guardado"); pop(); }}>Listo</button>} />
      <div className="sp-editor-stage"><Avatar cfg={cfg} size={270} stage={stageOf(lvl)} label="Vista previa de tu avatar" className="sp-live" /></div>
      <div className="sp-pad-x sp-stack">
        <Seg<"m" | "f"> label="Personaje base" value={cfg.base} onChange={(b) => dispatch({ t: "setBase", base: b })} items={[{ id: "m", label: "Masculino" }, { id: "f", label: "Femenino" }]} />
        <div className="sp-row sp-wrap"><button className="sp-btn sp-btn-ghost sp-btn-sm" onClick={randomize}><Shuffle size={16} aria-hidden="true" />Aleatorio</button><button className="sp-btn sp-btn-ghost sp-btn-sm" onClick={() => { dispatch({ t: "resetAvatar" }); toast("Avatar restablecido", "info"); }}><RotateCcw size={16} aria-hidden="true" />Restablecer</button><button className="sp-btn sp-btn-ghost sp-btn-sm" onClick={() => go("shop")}><ShoppingBag size={16} aria-hidden="true" />Tienda</button></div>
        <div className="sp-tabs" role="tablist" aria-label="Categorías del editor">{EDITOR_GROUPS.map((x) => <button key={x.id} role="tab" aria-selected={group === x.id} className="sp-tab" data-on={group === x.id} onClick={() => { setGroup(x.id); setNote(null); }}>{x.label}</button>)}</div>
        {note && <p className="sp-note sp-sm" role="status"><Lock size={14} aria-hidden="true" /> {note}. <button className="sp-link" onClick={() => go("shop")}>Ir a la tienda</button></p>}
        {g.slots.map((slot) => (
          <section key={slot} aria-label={SLOT_LABEL[slot]}>
            <h2 className="sp-h3">{SLOT_LABEL[slot]} <span className="sp-muted sp-xs">· {PARTS[slot].length} opciones</span></h2>
            <div className={PARTS[slot][0]?.color ? "sp-swatches" : "sp-opts"}>
              {PARTS[slot].map((o) => <OptionButton key={o.id} slot={slot} o={o} cfg={cfg} owned={me.owned} level={lvl} onPick={(locked) => pick(slot, o.id, locked)} />)}
            </div>
          </section>
        ))}
        <p className="sp-muted sp-xs">Gráficos provisionales. Los definitivos se cargan desde un CSV de metadatos con referencias a PNG (ver docs/preview-social.md), sin cambiar este editor.</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
/** Apariencia de ejemplo de cada etapa de evolución (vista previa; no cambia tu avatar). */
export function stageLook(cfg: AvatarConfig, stage: number): AvatarConfig {
  const b: AvatarConfig = { ...cfg, hat: "none", glasses: "none", accessory: "none", frame: "none", animation: "none" };
  if (stage === 0) return { ...b, top: "tee", shoes: "sneakers", expression: "neutral" };
  if (stage === 1) return { ...b, top: "polo", expression: "smile" };
  if (stage === 2) return { ...cfg, frame: "none" };
  if (stage === 3) return { ...b, top: "jacket", glasses: "aviator", accessory: "chain", frame: "violet", expression: "cool" };
  return { ...b, top: "bomber", glasses: "visor", accessory: "pearls", hat: "tophat", frame: "laurel", animation: "float", expression: "happy" };
}

export function EvolutionScreen() {
  const { state, pop, go } = useApp();
  const me = state.users[state.me];
  const lvl = levelFor(me);
  const cur = stageOf(lvl);
  const [a, setA] = useState(0);
  const [b, setB] = useState(Math.min(4, cur + 1));
  const [play, setPlay] = useState<number | null>(null);
  const [previewLvl, setPreviewLvl] = useState(lvl);
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current) window.clearInterval(timer.current); }, []);
  const run = () => {
    if (timer.current) window.clearInterval(timer.current);
    let i = 0;
    setPlay(0);
    timer.current = window.setInterval(() => { i++; if (i > 4) { if (timer.current) window.clearInterval(timer.current); setPlay(null); return; } setPlay(i); }, 1100);
  };
  const shown = play ?? stageOf(previewLvl);
  const unlocks = (si: number) => (Object.keys(PARTS) as Slot[]).flatMap((s) => PARTS[s].filter((o) => o.unlockLevel && o.unlockLevel >= STAGES[si].level && o.unlockLevel < (STAGES[si + 1]?.level ?? 99)).map((o) => `${SLOT_LABEL[s]}: ${o.label}`));
  return (
    <div className="sp-screen sp-screen-flush">
      <ScreenHeader title="Evolución" sub="Tu personaje crece con vos" onBack={pop} />
      <div className="sp-evo-stage" data-s={shown}>
        <div key={shown} className="sp-evo-av"><Avatar cfg={stageLook(me.avatar, shown)} size={260} stage={shown} label={`Avatar en etapa ${STAGES[shown].name}`} className="sp-live" /></div>
        <h2 className="sp-h1">{STAGES[shown].name}</h2><p className="sp-muted sp-center-t sp-pad-x">{STAGES[shown].blurb}</p>
        <button className="sp-btn" onClick={run} disabled={play !== null}><Play size={16} aria-hidden="true" />{play !== null ? "Reproduciendo…" : "Ver la evolución"}</button>
      </div>
      <div className="sp-pad sp-stack">
        <div className="sp-card sp-pad sp-stack"><label htmlFor="sp-evo-l" className="sp-row"><strong className="sp-grow">Vista previa por nivel</strong><span className="sp-pill sp-pill-violet">Nivel {previewLvl}</span></label>
          <input id="sp-evo-l" className="sp-range" type="range" min={1} max={20} value={previewLvl} onChange={(e) => { setPlay(null); setPreviewLvl(Number(e.target.value)); }} aria-valuetext={`Nivel ${previewLvl}, ${STAGES[stageOf(previewLvl)].name}`} />
          <p className="sp-muted sp-xs">Tu nivel real es {lvl} ({STAGES[cur].name}). Mové el control para ver etapas futuras.</p></div>
        <section className="sp-stack"><h2 className="sp-h2">Comparar etapas</h2>
          <div className="sp-two"><div className="sp-field"><label htmlFor="sp-ca">Antes</label><select id="sp-ca" className="sp-input" value={a} onChange={(e) => setA(Number(e.target.value))}>{STAGES.map((s, i) => <option key={s.name} value={i}>{s.name}</option>)}</select></div>
            <div className="sp-field"><label htmlFor="sp-cb">Después</label><select id="sp-cb" className="sp-input" value={b} onChange={(e) => setB(Number(e.target.value))}>{STAGES.map((s, i) => <option key={s.name} value={i}>{s.name}</option>)}</select></div></div>
          <div className="sp-compare">{[a, b].map((s, i) => <figure key={i}><Avatar cfg={stageLook(me.avatar, s)} size={190} stage={s} label={STAGES[s].name} /><figcaption>{STAGES[s].name}</figcaption></figure>)}<span className="sp-compare-arrow" aria-hidden="true"><ArrowRight size={20} /></span></div>
        </section>
        <section className="sp-stack"><h2 className="sp-h2">Etapas</h2>
          <ol className="sp-list">{STAGES.map((s, i) => {
            const reached = i <= cur;
            const items = unlocks(i);
            return (
              <li key={s.name} className="sp-card sp-pad sp-row sp-stage" data-on={reached} data-cur={i === cur}>
                <Avatar cfg={stageLook(me.avatar, i)} mode="bust" size={64} label="" />
                <span className="sp-grow"><strong>{s.name}</strong><span className="sp-muted sp-sm block">Nivel {s.level}+ · {xpAt(s.level) === 0 ? "Inicio" : `${num(xpAt(s.level))} XP`}</span>
                  {items.length > 0 && <span className="sp-xs block">Desbloquea: {items.join(" · ")}</span>}</span>
                <span className="sp-pill" data-st={reached ? "going" : undefined}>{i === cur ? "Actual" : reached ? "Logrado" : <><Lock size={12} aria-hidden="true" />Bloqueado</>}</span>
              </li>
            );
          })}</ol>
        </section>
        <p className="sp-muted sp-xs">El XP viene de explorar bares, compartir y organizar salidas. Los pedidos suman un XP fijo con tope diario; no se premia consumir más alcohol.</p>
        <button className="sp-btn sp-btn-ghost" onClick={() => go("shop")}>Ver apariencias en la tienda</button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
type ShopCat = { id: string; label: string; slots: Slot[]; icon: ReactNode };
const SHOP_CATS: ShopCat[] = [
  { id: "hat", label: "Sombreros", slots: ["hat"], icon: <Crown size={16} /> }, { id: "glasses", label: "Lentes", slots: ["glasses"], icon: <Glasses size={16} /> },
  { id: "ropa", label: "Ropa", slots: ["top", "pants"], icon: <Shirt size={16} /> }, { id: "shoes", label: "Zapatos", slots: ["shoes"], icon: <Footprints size={16} /> },
  { id: "acc", label: "Accesorios", slots: ["accessory"], icon: <Gem size={16} /> }, { id: "anim", label: "Animaciones", slots: ["animation"], icon: <Zap size={16} /> },
  { id: "special", label: "Especiales", slots: ["frame"], icon: <Sparkles size={16} /> },
];
const omit = (t: Partial<Record<Slot, string>>, k: Slot) => { const n = { ...t }; delete n[k]; return n; };
function useCountUp(target: number) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = from.current, t0 = performance.now();
    if (start === target) return;
    let raf = 0;
    const tick = (t: number) => { const k = Math.min(1, (t - t0) / 700); setV(Math.round(start + (target - start) * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(tick); else from.current = target; };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return v;
}

export function ShopScreen() {
  const { state, dispatch, pop, go, toast } = useApp();
  const me = state.users[state.me];
  const lvl = levelFor(me);
  const [cat, setCat] = useState("hat");
  const [tryOn, setTryOn] = useState<Partial<Record<Slot, string>>>({});
  const [flash, setFlash] = useState(0);
  const coins = useCountUp(me.coins);
  const c = SHOP_CATS.find((x) => x.id === cat)!;
  const items = c.slots.flatMap((s) => PARTS[s].filter((o) => o.price).map((o) => ({ slot: s, o })));
  const preview: AvatarConfig = { ...me.avatar, ...tryOn };
  return (
    <div className="sp-screen sp-screen-flush">
      <ScreenHeader title="Tienda" sub="Accesorios para tu avatar" onBack={pop} right={<button className="sp-coinbtn" onClick={() => go("coins")} aria-label={`Tenés ${num(me.coins)} Avatar Coins. Comprar más`}><CoinGlyph size={18} /><span>{num(coins)}</span></button>} />
      <div className="sp-shop-stage" data-flash={flash} key={`f${flash}`}><Avatar cfg={preview} size={210} stage={stageOf(lvl)} label="Vista previa en la tienda" className="sp-live" />
        {Object.keys(tryOn).length > 0 && <button className="sp-btn sp-btn-ghost sp-btn-sm" onClick={() => setTryOn({})}>Quitar pruebas</button>}</div>
      <div className="sp-pad-x"><div className="sp-tabs sp-scroll-x" role="tablist" aria-label="Categorías de la tienda">{SHOP_CATS.map((x) => <button key={x.id} role="tab" aria-selected={cat === x.id} className="sp-tab" data-on={cat === x.id} onClick={() => setCat(x.id)}>{x.icon}{x.label}</button>)}</div></div>
      <ul className="sp-list sp-pad">
        {items.map(({ slot, o }) => {
          const key = itemKey(slot, o.id);
          const owned = me.owned.includes(key);
          const equipped = me.avatar[slot] === o.id;
          const lock = !!o.unlockLevel && lvl < o.unlockLevel && !owned;
          const short = (o.price ?? 0) - me.coins;
          return (
            <li key={key} className="sp-card sp-shop-item" data-r={RARITY_TONE[o.rarity ?? "común"]}>
              <Avatar cfg={{ ...me.avatar, [slot]: o.id }} mode="bust" size={78} label={`${o.label} puesto`} className="sp-shop-th" />
              <div className="sp-grow"><strong>{o.label}</strong>
                <p className="sp-row sp-wrap"><span className="sp-rar" data-r={RARITY_TONE[o.rarity ?? "común"]}>{o.rarity}</span><span className="sp-xs sp-muted">{SLOT_LABEL[slot]}</span></p>
                <p className="sp-row"><CoinGlyph size={16} /><strong>{num(o.price ?? 0)}</strong>{owned && <span className="sp-pill sp-pill-ok">En tu inventario</span>}{lock && <span className="sp-pill sp-pill-warn"><Lock size={12} aria-hidden="true" />Nivel {o.unlockLevel}</span>}</p>
                {!owned && !lock && short > 0 && <p className="sp-xs sp-muted">Te faltan {num(short)} monedas.</p>}
              </div>
              <div className="sp-shop-act">
                {owned ? <button className="sp-btn sp-btn-sm" disabled={equipped} onClick={() => { dispatch({ t: "setPart", slot, id: o.id }); setTryOn((t) => { const n = { ...t }; delete n[slot]; return n; }); toast(`${o.label} equipado`); }}>{equipped ? "Equipado" : "Equipar"}</button>
                  : <>
                    <button className="sp-btn sp-btn-ghost sp-btn-sm" aria-pressed={tryOn[slot] === o.id} onClick={() => setTryOn((t) => (t[slot] === o.id ? omit(t, slot) : { ...t, [slot]: o.id }))}>{tryOn[slot] === o.id ? "Probando" : "Probar"}</button>
                    <button className="sp-btn sp-btn-sm" disabled={lock || short > 0} onClick={() => { dispatch({ t: "buyItem", slot, id: o.id }); setFlash((f) => f + 1); toast(`Compraste ${o.label}: ya está en tu inventario`); }}>Comprar</button>
                  </>}
              </div>
            </li>
          );
        })}
      </ul>
      {items.length === 0 && <Empty icon={<ShoppingBag size={26} />} title="Sin artículos" text="Pronto habrá más." />}
    </div>
  );
}

// ---------------------------------------------------------------------------
export function CoinsScreen() {
  const { state, dispatch, pop, toast } = useApp();
  const me = state.users[state.me];
  const [sel, setSel] = useState<string | null>(null);
  const [phase, setPhase] = useState<"idle" | "paying" | "done">("idle");
  const coins = useCountUp(me.coins);
  const pack = PACKS.find((p) => p.id === sel);
  const pay = () => {
    if (!pack) return;
    setPhase("paying");
    window.setTimeout(() => { dispatch({ t: "buyCoins", packId: pack.id }); setPhase("done"); toast(`+${num(pack.coins + pack.bonus)} monedas acreditadas`); }, 1300);
  };
  return (
    <div className="sp-screen">
      <ScreenHeader title="Comprar monedas" onBack={pop} sub="Paquetes de Avatar Coins" />
      <div className="sp-pad sp-stack">
        <div className="sp-card sp-pad sp-row"><CoinGlyph size={28} /><span className="sp-grow"><span className="sp-muted sp-sm block">Tu saldo</span><strong className="sp-bal-big" aria-live="polite">{num(coins)}</strong></span></div>
        <p className="sp-banner"><Sparkles size={16} aria-hidden="true" /> Compra simulada. No se conecta ningún pago real ni se piden datos de tarjeta.</p>
        <ul className="sp-packs">{PACKS.map((p) => (
          <li key={p.id}><button className="sp-pack" data-on={sel === p.id} aria-pressed={sel === p.id} onClick={() => { setSel(p.id); setPhase("idle"); }}>
            {p.tag && <span className="sp-pack-tag">{p.tag}</span>}
            <CoinGlyph size={30} /><strong>{num(p.coins)}</strong><span className="sp-xs sp-muted">{p.bonus ? `+${p.bonus} de regalo` : "monedas"}</span><span className="sp-pack-price">{money(p.price)}</span>
          </button></li>
        ))}</ul>
        {pack && phase !== "done" && (
          <div className="sp-card sp-pad sp-stack">
            <dl className="sp-sum"><div><dt>Paquete</dt><dd>{num(pack.coins)} monedas</dd></div>{pack.bonus > 0 && <div><dt>Bono</dt><dd>+{pack.bonus}</dd></div>}<div><dt>Método</dt><dd>Sandbox ONZA</dd></div><div className="sp-sum-t"><dt>Total (simulado)</dt><dd>{money(pack.price)}</dd></div></dl>
            <button className="sp-btn sp-btn-lg" onClick={pay} disabled={phase === "paying"}>{phase === "paying" ? <><Loader2 size={18} className="sp-spin-i" aria-hidden="true" />Acreditando…</> : `Pagar ${money(pack.price)} (simulado)`}</button>
          </div>
        )}
        {phase === "done" && pack && <div className="sp-done" role="status"><div className="sp-done-ic"><Check size={30} aria-hidden="true" /></div><h2 className="sp-h2">¡Monedas acreditadas!</h2><p className="sp-muted">Sumaste {num(pack.coins + pack.bonus)} Avatar Coins (simulado).</p><button className="sp-btn" onClick={pop}>Volver</button></div>}
      </div>
    </div>
  );
}

export function PrivacyScreen() {
  const { state, dispatch, pop, toast } = useApp();
  const me = state.users[state.me];
  return (
    <div className="sp-screen">
      <ScreenHeader title="Privacidad y presencia" onBack={pop} />
      <div className="sp-pad sp-stack">
        <label className="sp-switch-row sp-card sp-pad"><input type="checkbox" checked={me.visible} onChange={(e) => { dispatch({ t: "setVisible", v: e.target.checked }); toast(e.target.checked ? "Presencia visible" : "Presencia oculta", "info"); }} /><span className="sp-grow"><strong>Mostrar mi presencia en bares</strong><span className="sp-muted sp-sm block">Sin esto activo no aparecés en «Personas presentes» ni podés recibir tragos.</span></span></label>
        <div className="sp-card sp-pad sp-field"><label htmlFor="sp-pa">Finalizar presencia automáticamente</label>
          <select id="sp-pa" className="sp-input" value={me.autoEnd} onChange={(e) => dispatch({ t: "setAutoEnd", v: e.target.value as typeof me.autoEnd })}><option value="3h">A las 3 horas</option><option value="close">Al cierre del bar</option><option value="off">Solo manualmente</option></select></div>
        <div className="sp-card sp-pad sp-row"><Check size={18} aria-hidden="true" /><span className="sp-grow"><strong>Mayoría de edad</strong><span className="sp-muted sp-sm block">{person(state.me).ageVerified ? "Verificada (simulado). Necesaria para enviar o recibir bebidas alcohólicas." : "Sin verificar. Solo podés usar bebidas sin alcohol."}</span></span></div>
        <section><h2 className="sp-h2">Bloqueados ({me.blocked.length})</h2>{me.blocked.length === 0 ? <p className="sp-muted sp-sm">No bloqueaste a nadie.</p> : <ul className="sp-list">{me.blocked.map((x) => <li key={x} className="sp-row"><PersonAvatar id={x} size={36} /><span className="sp-grow">{person(x).name}</span><button className="sp-btn sp-btn-ghost sp-btn-sm" onClick={() => dispatch({ t: "unblock", id: x })}>Desbloquear</button></li>)}</ul>}</section>
        <p className="sp-muted sp-xs">Maqueta con datos ficticios guardados solo en este navegador. {presentAt(state, "casa-selva").length} personas ficticias aparecen en Casa Selva.</p>
      </div>
    </div>
  );
}
