"use client";
import { Heart, Lock, MapPin, Minus, Plus, Search, Check, Locate, Users, Compass } from "lucide-react"
import { useRef, useState, type PointerEvent as RPointerEvent } from "react"
import { useApp } from "./app-context"
import { BARS, CATEGORIES, ZONES, ZONE_CENTER, bar, type Bar, type Category, type Zone } from "./data"
import { presentAt, progressIn } from "./store"
import { BarCover, Empty, Meter, PersonAvatar, ScreenHeader, Seg, useFirstLoad, Skeleton } from "./ui"

type Status = "all" | "visited" | "new" | "fav";
const W = 800, H = 1000;
const ZONE_POS = ZONE_CENTER;

export const friendsWho = (visitedBy: (id: string) => boolean, friends: string[]) => friends.filter(visitedBy);

function MapBackdrop() {
  return (
    <svg className="sp-map-bg" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <defs>
        <linearGradient id="spSea" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#0d1022" /><stop offset="1" stopColor="#16143a" /></linearGradient>
        <linearGradient id="spLand" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1f1c2c" /><stop offset="1" stopColor="#272238" /></linearGradient>
        <pattern id="spGrid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#ffffff" strokeOpacity=".035" /></pattern>
      </defs>
      <rect width={W} height={H} fill="url(#spSea)" />
      <path d="M170 60 C260 40 360 70 420 110 C520 100 640 140 800 150 V1000 H300 C230 960 190 900 210 840 C170 790 200 740 170 700 C130 660 190 600 190 560 C150 500 230 460 220 420 C190 380 230 330 260 300 C220 240 160 180 170 60Z" fill="url(#spLand)" stroke="#3a3452" strokeWidth="2" />
      <rect width={W} height={H} fill="url(#spGrid)" />
      <path d="M340 150 C420 260 520 280 600 330 C700 380 700 470 760 520 M330 460 C400 540 500 580 560 640 M300 700 C380 760 430 830 500 900" stroke="#34304a" strokeWidth="5" fill="none" strokeLinecap="round" opacity=".7" />
      {ZONES.map((z) => <g key={z}><circle cx={ZONE_POS[z].x} cy={ZONE_POS[z].y} r="150" fill="#7b5cff" opacity=".07" /><text x={ZONE_POS[z].x} y={ZONE_POS[z].y - 160} textAnchor="middle" fill="#a79bd6" fontSize="18" fontWeight="600" letterSpacing=".08em">{z.toUpperCase()}</text></g>)}
      <text x="70" y="300" fill="#4c4a78" fontSize="22" fontStyle="italic" transform="rotate(-8 70 300)">Océano Pacífico</text>
    </svg>
  );
}

export function ExploreScreen() {
  const { state, go, toast } = useApp();
  const loading = useFirstLoad("explore");
  const me = state.users[state.me];
  const [status, setStatus] = useState<Status>("all");
  const [cats, setCats] = useState<Category[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [view, setView] = useState({ k: 0.5, x: 10, y: -30 });
  const [anim, setAnim] = useState(true);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  const matches = (b: Bar) => {
    const v = me.visited.includes(b.id);
    if (status === "visited" && !v) return false;
    if (status === "new" && v) return false;
    if (status === "fav" && !me.favorites.includes(b.id)) return false;
    return !cats.length || cats.includes(b.cat);
  };
  const shown = BARS.filter(matches);
  const onDown = (e: RPointerEvent) => { drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false }; setAnim(false); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); };
  const onMove = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (Math.abs(dx) + Math.abs(dy) > 5) d.moved = true;
    setView((v) => ({ ...v, x: d.vx + dx, y: d.vy + dy }));
  };
  const onUp = () => { setTimeout(() => { drag.current = null; }, 0); setAnim(true); };
  const zoom = (f: number) => {
    const el = box.current;
    const cx = (el?.clientWidth ?? 400) / 2, cy = (el?.clientHeight ?? 400) / 2;
    setView((v) => { const k = Math.max(0.35, Math.min(1.6, v.k * f)); const r = k / v.k; return { k, x: cx - (cx - v.x) * r, y: cy - (cy - v.y) * r }; });
  };
  const focusOn = (xs: number[], ys: number[], k = 1) => {
    const el = box.current;
    const cx = (el?.clientWidth ?? 400) / 2, cy = (el?.clientHeight ?? 400) / 2;
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
    setAnim(true);
    setView({ k, x: cx - mx * k, y: cy - my * k });
  };
  const flyZone = (z: Zone) => { const l = BARS.filter((b) => b.zone === z); focusOn(l.map((b) => b.x), l.map((b) => b.y), 0.95); };
    const visitedCount = me.visited.length;
  const selected = sel ? bar(sel) : null;

  return (
    <div className="sp-screen sp-screen-flush">
      <ScreenHeader title="Explorar" sub="Mapa de bares de Guanacaste" right={<button className="sp-icon-btn" aria-label="Centrar mapa" onClick={() => { setAnim(true); setView({ k: 0.5, x: 10, y: -30 }); setSel(null); }}><Locate size={20} aria-hidden="true" /></button>} />
      {loading ? <div className="sp-pad"><Skeleton rows={1} h={380} /><Skeleton rows={2} h={70} /></div> : (
        <>
          <div className="sp-explore-prog sp-card">
            <div className="sp-row"><Compass size={18} aria-hidden="true" /><strong>Guanacaste: {visitedCount} de {BARS.length} bares desbloqueados</strong></div>
            <Meter value={visitedCount} max={BARS.length} label="Progreso de exploración en Guanacaste" />
          </div>
          <div className="sp-filters">
            <Seg<Status> label="Estado" value={status} onChange={setStatus} items={[{ id: "all", label: "Todos" }, { id: "visited", label: "Visitados" }, { id: "new", label: "Por descubrir" }, { id: "fav", label: "Favoritos" }]} />
            <div className="sp-chips sp-scroll-x" role="group" aria-label="Categorías">
              {CATEGORIES.map((c) => <button key={c} className="sp-tag" data-on={cats.includes(c)} aria-pressed={cats.includes(c)} onClick={() => setCats((l) => (l.includes(c) ? l.filter((x) => x !== c) : [...l, c]))}>{c}</button>)}
            </div>
          </div>
          <div className="sp-map" ref={box} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} role="region" aria-label="Mapa interactivo. Arrastrá para mover; usá los botones para acercar.">
            <div className="sp-map-layer" data-anim={anim} style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`, ["--ik" as string]: 1 / view.k }}>
              <MapBackdrop />
              {BARS.map((b) => {
                const v = me.visited.includes(b.id);
                const dim = !matches(b);
                const friends = me.friends.filter((f) => state.users[f].visited.includes(b.id)).length;
                return (
                  <button key={b.id} className="sp-pin" data-visited={v} data-fav={me.favorites.includes(b.id)} data-sel={sel === b.id} data-dim={dim} style={{ left: b.x, top: b.y }}
                    aria-label={`${b.name}, ${v ? "visitado" : "por descubrir"}, ${friends} amigos lo visitaron`} onClick={(e) => { e.stopPropagation(); if (drag.current?.moved) return; setSel(b.id); }} onPointerDown={(e) => e.stopPropagation()}>
                    <span className="sp-pin-d">{v ? <Check size={14} aria-hidden="true" /> : <Lock size={12} aria-hidden="true" />}</span>
                    {friends > 0 && <span className="sp-pin-f">{friends}</span>}
                    {(view.k > 0.85 || sel === b.id) && <span className="sp-pin-l">{b.name}</span>}
                  </button>
                );
              })}
            </div>
            <div className="sp-zoom">
              <button className="sp-icon-btn" onClick={() => zoom(1.35)} aria-label="Acercar"><Plus size={20} aria-hidden="true" /></button>
              <button className="sp-icon-btn" onClick={() => zoom(1 / 1.35)} aria-label="Alejar"><Minus size={20} aria-hidden="true" /></button>
            </div>
            <p className="sp-map-note sp-xs">Mapa ilustrativo · bares ficticios</p>
          </div>

          {selected ? <BarPeek b={selected} onOpen={() => go("bar", selected.id)} onClose={() => setSel(null)} /> : (
            <p className="sp-muted sp-sm sp-pad-x">Tocá un pin para ver el bar. {shown.length} de {BARS.length} bares con estos filtros.</p>
          )}

          <section className="sp-pad" aria-label="Progreso por zona">
            <h2 className="sp-h2">Progreso por zona</h2>
            <ul className="sp-list">
              {ZONES.map((z) => { const p = progressIn(me.visited, z); return (
                <li key={z}>
                  <button className="sp-zone" onClick={() => { flyZone(z); toast(`Mapa centrado en ${z}`, "info"); }}>
                    <span className="sp-grow"><strong>{z}</strong><span className="sp-muted sp-sm">{p.done} de {p.total} bares{p.done === p.total ? " · zona completa" : ""}</span></span>
                    <span className="sp-zone-m"><Meter value={p.done} max={p.total} label={`Progreso en ${z}`} tone={p.done === p.total ? "gold" : "violet"} /></span>
                  </button>
                </li>
              ); })}
            </ul>
          </section>
          {shown.length === 0 && <Empty icon={<Search size={26} />} title="Sin bares con estos filtros" text="Probá con otra categoría o volvé a «Todos»." action={<button className="sp-btn" onClick={() => { setStatus("all"); setCats([]); }}>Limpiar filtros</button>} />}
        </>
      )}
    </div>
  );
}

export function BarPeek({ b, onOpen, onClose }: { b: Bar; onOpen: () => void; onClose: () => void }) {
  const { state, dispatch, go } = useApp();
  const me = state.users[state.me];
  const v = me.visited.includes(b.id);
  const fv = me.friends.filter((f) => state.users[f].visited.includes(b.id));
  const here = me.checkIn?.barId === b.id;
  const fav = me.favorites.includes(b.id);
  return (
    <article className="sp-peek sp-card" aria-label={`Detalle de ${b.name}`}>
      <button className="sp-peek-img" onClick={onOpen} aria-label={`Abrir la página de ${b.name}`}><BarCover b={b} />{!v && <span className="sp-peek-lock"><Lock size={16} aria-hidden="true" />Por descubrir</span>}</button>
      <div className="sp-peek-b">
        <div className="sp-row"><div className="sp-grow"><h2 className="sp-h2">{b.name}</h2><p className="sp-muted sp-sm sp-row"><MapPin size={14} aria-hidden="true" />{b.zone} · {b.cat}</p></div>
          <button className="sp-icon-btn" aria-pressed={fav} aria-label={fav ? "Quitar de favoritos" : "Agregar a favoritos"} onClick={() => dispatch({ t: "favorite", barId: b.id })}><Heart size={20} aria-hidden="true" fill={fav ? "currentColor" : "none"} className={fav ? "sp-fav-on" : ""} /></button>
          <button className="sp-icon-btn" onClick={onClose} aria-label="Cerrar detalle">×</button></div>
        <div className="sp-row sp-wrap">
          {fv.length > 0 ? <><span className="sp-faces">{fv.slice(0, 4).map((f) => <PersonAvatar key={f} id={f} size={28} />)}</span><span className="sp-sm">{fv.length} {fv.length === 1 ? "amigo lo visitó" : "amigos lo visitaron"}</span></> : <span className="sp-sm sp-muted">Ninguno de tus amigos lo visitó todavía</span>}
        </div>
        <div className="sp-row sp-wrap">
          {here ? <span className="sp-pill sp-pill-ok"><Check size={14} aria-hidden="true" />Estás acá</span> : <button className="sp-btn" onClick={() => dispatch({ t: "checkIn", barId: b.id })}><MapPin size={16} aria-hidden="true" />{v ? "Hacer check-in" : "Check-in y desbloquear"}</button>}
          <button className="sp-btn sp-btn-ghost" onClick={() => go("bar", `${b.id}|menu`)}>Ver menú</button>
          <button className="sp-btn sp-btn-ghost" onClick={onOpen}><Users size={16} aria-hidden="true" />Comunidad</button>
        </div>
        {!v && !here && <p className="sp-muted sp-xs">Check-in simulado: se valida que estés a menos de 100 m del local (en el producto real, con tu ubicación y consentimiento).</p>}
      </div>
    </article>
  );
}

export function BarsScreen() {
  const { state, go } = useApp();
  const loading = useFirstLoad("bars");
  const me = state.users[state.me];
  const [q, setQ] = useState("");
  const [zone, setZone] = useState<Zone | "all">("all");
  const list = BARS.filter((b) => (zone === "all" || b.zone === zone) && b.name.toLowerCase().includes(q.trim().toLowerCase()));
  const sorted = [...list].sort((a, b) => presentAt(state, b.id).length - presentAt(state, a.id).length);
  return (
    <div className="sp-screen">
      <ScreenHeader title="Bares" sub="Menús, comunidad y personas presentes" />
      <div className="sp-pad-x sp-stack">
        <div className="sp-search"><Search size={18} aria-hidden="true" /><label className="sp-vh" htmlFor="sp-q">Buscar un bar</label><input id="sp-q" className="sp-input" placeholder="Buscar un bar" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="sp-chips sp-scroll-x" role="group" aria-label="Zona">
          {(["all", ...ZONES] as const).map((z) => <button key={z} className="sp-tag" data-on={zone === z} aria-pressed={zone === z} onClick={() => setZone(z)}>{z === "all" ? "Todas" : z}</button>)}
        </div>
      </div>
      {loading ? <Skeleton rows={4} h={170} /> : sorted.length === 0 ? <Empty icon={<Search size={26} />} title="No encontramos ese bar" text="Revisá el nombre o cambiá de zona." action={<button className="sp-btn" onClick={() => { setQ(""); setZone("all"); }}>Ver todos</button>} /> : (
        <ul className="sp-list sp-pad-x">
          {sorted.map((b) => {
            const present = presentAt(state, b.id);
            const v = me.visited.includes(b.id);
            const fv = me.friends.filter((f) => state.users[f].visited.includes(b.id)).length;
            return (
              <li key={b.id}>
                <button className="sp-card sp-bar-card" onClick={() => go("bar", b.id)}>
                  <BarCover b={b} />
                  <span className="sp-bar-card-b">
                    <span className="sp-row"><strong className="sp-h2 sp-grow">{b.name}</strong>{v ? <span className="sp-pill sp-pill-ok"><Check size={13} aria-hidden="true" />Visitado</span> : <span className="sp-pill"><Lock size={13} aria-hidden="true" />Por descubrir</span>}</span>
                    <span className="sp-muted sp-sm">{b.zone} · {b.cat} · {b.open}</span>
                    <span className="sp-row sp-wrap">
                      <span className="sp-faces">{present.slice(0, 4).map((p) => <PersonAvatar key={p.id} id={p.id} size={26} />)}</span>
                      <span className="sp-sm">{present.length} {present.length === 1 ? "presente" : "presentes"} · {fv} {fv === 1 ? "amigo" : "amigos"}</span>
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
