"use client";
import { Check, Lock, MapPin, Wine } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, type PointerEvent as RPE } from "react";
import { AvatarView } from "@/features/game/components/avatar-view";
import type { AvatarCard, BarMap, Presence } from "@/features/game/types";
import { socialApi } from "./api";
import { GiftSheet } from "./gift-sheet";
import type { ProductOption } from "./server/data";
import { Meter, Note } from "./ui";

const W = 800, H = 600, PAD = 70;

/** Mapa de bares: desbloqueados (visita verificada) y por descubrir, con presencia, check-in y regalos. */
export function BarMapView({ map, presence, products, checkedIn, giftsAvailable }: { map: BarMap; presence: Record<string, Presence>; products: Record<string, ProductOption[]>; checkedIn: string | null; giftsAvailable: boolean }) {
  const router = useRouter();
  const pts = useMemo(() => {
    const geo = map.venues.filter((v) => v.latitude !== null && v.longitude !== null);
    const lats = geo.map((v) => v.latitude!), lons = geo.map((v) => v.longitude!);
    const [minLa, maxLa, minLo, maxLo] = [Math.min(...lats), Math.max(...lats), Math.min(...lons), Math.max(...lons)];
    return map.venues.map((v, i) => {
      if (v.latitude === null || v.longitude === null || geo.length < 2) return { v, x: PAD + ((i * 137) % (W - 2 * PAD)), y: PAD + ((i * 89) % (H - 2 * PAD)) };
      const x = PAD + ((v.longitude - minLo) / Math.max(1e-6, maxLo - minLo)) * (W - 2 * PAD);
      const y = PAD + (1 - (v.latitude - minLa) / Math.max(1e-6, maxLa - minLa)) * (H - 2 * PAD);
      return { v, x, y };
    });
  }, [map.venues]);
  const [sel, setSel] = useState<string | null>(null);
  const [view, setView] = useState({ k: 0.5, x: 0, y: 20 });
  const [anim, setAnim] = useState(true);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);
  const [gift, setGift] = useState<AvatarCard | null>(null);
  const venue = map.venues.find((v) => v.venueId === sel);
  const here = sel ? presence[sel] : undefined;
  const zoom = (f: number) => setView((v) => ({ ...v, k: Math.max(0.3, Math.min(1.6, v.k * f)) }));
  const onDown = (e: RPE) => { drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false }; setAnim(false); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); };
  const onMove = (e: RPE) => { const d = drag.current; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.abs(dx) + Math.abs(dy) > 5) d.moved = true; setView((v) => ({ ...v, x: d.vx + dx, y: d.vy + dy })); };
  const onUp = () => { window.setTimeout(() => { drag.current = null; }, 0); setAnim(true); };
  const checkin = async (venueId: string) => {
    setBusy(true); setMsg(null);
    const r = await socialApi({ action: "checkin", venueId, minutes: 120, share: true });
    setBusy(false);
    if (!r.ok) return setMsg({ tone: "danger", text: r.message });
    setMsg({ tone: "ok", text: "Marcaste que estás acá por 2 horas. Tus amistades lo ven." });
    router.refresh();
  };
  return (
    <div className="sx-stack">
      <div className="sx-card sx-stack sx-tight"><strong>Desbloqueaste {map.unlocked} de {map.total} bares</strong><Meter value={map.unlocked} max={map.total} label="Bares desbloqueados" /><span className="sx-muted sx-xs">Un bar se desbloquea con un pedido entregado ahí: una visita verificada, no un check-in.</span></div>
      <div className="sx-map" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} role="region" aria-label="Mapa de bares. Arrastrá para moverlo.">
        <div className="sx-map-layer" data-anim={anim} style={{ width: W, height: H, transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`, ["--ik" as string]: 1 / view.k }}>
          <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={{ position: "absolute", inset: 0 }}>
            <rect width={W} height={H} fill="#121528" />
            <path d="M0 80 C200 40 360 120 520 90 S760 130 800 110 V600 H0Z" fill="#1d1a2b" stroke="#34304a" />
            {Array.from({ length: 12 }, (_, i) => <path key={i} d={`M${i * 70} 0V600`} stroke="#ffffff08" />)}
          </svg>
          {pts.map(({ v, x, y }) => (
            <button key={v.venueId} className="sx-pin" data-unlocked={v.unlocked} data-sel={sel === v.venueId} style={{ left: x, top: y }} aria-label={`${v.unlocked ? v.name : "Bar por descubrir"}${v.zone ? `, ${v.zone}` : ""}`}
              onPointerDown={(e) => e.stopPropagation()} onClick={() => !drag.current?.moved && setSel(v.venueId)}>
              <span>{v.unlocked ? <Check size={14} aria-hidden="true" /> : <Lock size={12} aria-hidden="true" />}</span>
              {(sel === v.venueId || view.k > 0.9) && <span className="sx-pin-l">{v.unlocked ? v.name : "Por descubrir"}</span>}
            </button>
          ))}
        </div>
        <div className="sx-map-zoom"><button onClick={() => zoom(1.3)} aria-label="Acercar">+</button><button onClick={() => zoom(1 / 1.3)} aria-label="Alejar">−</button></div>
      </div>
      {msg && <Note tone={msg.tone}>{msg.text}</Note>}
      {venue ? (
        <article className="sx-card sx-stack sx-tight" aria-label={`Detalle de ${venue.name ?? "bar"}`}>
          <div className="sx-row"><MapPin size={18} aria-hidden="true" /><strong className="sx-grow">{venue.unlocked ? venue.name : "Bar por descubrir"}</strong><span className={`sx-pill ${venue.unlocked ? "sx-pill-ok" : ""}`}>{venue.unlocked ? `${venue.visits} ${venue.visits === 1 ? "visita" : "visitas"}` : "Bloqueado"}</span></div>
          <span className="sx-muted sx-sm">{venue.zone || "Sin zona"}{!venue.unlocked && " · Pedí y retirá ahí para desbloquearlo."}</span>
          <div className="sx-row sx-wrap">
            <Link className="sx-btn sx-btn-ghost sx-btn-sm" href={`/v/${venue.slug}`}>Ver el bar</Link>
            {checkedIn === venue.venueId ? <span className="sx-pill sx-pill-ok">Estás acá</span> : <button className="sx-btn sx-btn-sm" disabled={busy} onClick={() => checkin(venue.venueId)}><MapPin size={14} aria-hidden="true" />Estoy acá</button>}
          </div>
          {here && (here.people.length > 0 || here.total_active !== null) && (
            <div className="sx-stack sx-tight">
              <strong className="sx-sm">Quién está{here.total_active !== null ? ` · ${here.total_active} personas` : ""}</strong>
              {here.people.length === 0 ? <span className="sx-muted sx-sm">Tus amistades que compartan que están acá aparecen aquí.</span> : (
                <ul className="sx-list">{here.people.map((p) => (
                  <li key={p.user_id} className="sx-person"><AvatarView card={p} size={40} label={`Avatar de @${p.username}`} /><span className="sx-grow"><strong>@{p.username}</strong><span className="sx-muted sx-xs">Nivel {p.level}</span></span>
                    <button className="sx-btn sx-btn-sm sx-btn-gift" onClick={() => setGift(p)}><Wine size={14} aria-hidden="true" />Enviar un trago</button></li>
                ))}</ul>
              )}
            </div>
          )}
        </article>
      ) : <p className="sx-muted sx-sm" style={{ margin: 0 }}>Tocá un bar del mapa para ver el detalle.</p>}
      {gift && venue && <GiftSheet to={gift} venue={{ id: venue.venueId, name: venue.name ?? "el bar" }} products={products[venue.venueId] ?? []} available={giftsAvailable} onClose={() => setGift(null)} />}
    </div>
  );
}
