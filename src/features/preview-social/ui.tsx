"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { ChevronLeft, Wallet, Zap, X } from "lucide-react"
import { useEffect, useState, type ReactNode } from "react"
import { Avatar } from "./avatar"
import { useApp } from "./app-context"
import { PEOPLE, bar, type Bar } from "./data"

export const money = (n: number) => `₡${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
export const num = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/** Hoja inferior accesible (foco atrapado, Escape, etiqueta). */
export function Sheet({ open, onClose, title, children, tall = false, label }: { open: boolean; onClose: () => void; title: string; children: ReactNode; tall?: boolean; label?: string }) {
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal container={typeof document !== "undefined" ? document.querySelector<HTMLElement>(".sp-phone") ?? undefined : undefined}>
        <Dialog.Overlay className="sp-scrim" />
        <Dialog.Content className={`sp-sheet ${tall ? "sp-sheet-tall" : ""}`} aria-describedby={undefined}>
          <div className="sp-sheet-grab" aria-hidden="true" />
          <div className="sp-sheet-head">
            <Dialog.Title className="sp-h2">{label ?? title}</Dialog.Title>
            <Dialog.Close className="sp-icon-btn" aria-label="Cerrar"><X size={20} aria-hidden="true" /></Dialog.Close>
          </div>
          <div className="sp-sheet-body">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const seen = new Set<string>();
/** Skeleton la primera vez que se entra a una pantalla en esta visita. */
export function useFirstLoad(key: string, ms = 420) {
  const [loading, setLoading] = useState(() => !seen.has(key));
  useEffect(() => {
    if (!loading) return;
    const t = window.setTimeout(() => { seen.add(key); setLoading(false); }, ms);
    return () => window.clearTimeout(t);
  }, [loading, key, ms]);
  return loading;
}
export function Skeleton({ rows = 3, h = 84 }: { rows?: number; h?: number }) {
  return (
    <div className="sp-skel" aria-busy="true" aria-label="Cargando">
      {Array.from({ length: rows }, (_, i) => <div key={i} className="sp-skel-row" style={{ height: h }} />)}
    </div>
  );
}

export function Empty({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="sp-empty">
      <div className="sp-empty-ic" aria-hidden="true">{icon}</div>
      <p className="sp-empty-t">{title}</p>
      <p className="sp-muted">{text}</p>
      {action}
    </div>
  );
}

export function Seg<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: { id: T; label: string }[]; label: string }) {
  return (
    <div className="sp-seg" role="tablist" aria-label={label}>
      {items.map((i) => (
        <button key={i.id} role="tab" aria-selected={value === i.id} className="sp-seg-b" data-on={value === i.id} onClick={() => onChange(i.id)}>{i.label}</button>
      ))}
    </div>
  );
}

export function Meter({ value, max, label, tone = "violet" }: { value: number; max: number; label: string; tone?: "violet" | "gold" | "green" }) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  return (
    <div className="sp-meter" role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={max} aria-label={label}>
      <div className="sp-meter-fill" data-tone={tone} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function CoinGlyph({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" className="sp-coin">
      <circle cx="10" cy="10" r="9" fill="#e8b84a" /><circle cx="10" cy="10" r="6.4" fill="none" stroke="#a97812" strokeWidth="1.4" /><path d="M8 7.2v5.6M12 7.2v5.6M7 10h6" stroke="#a97812" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
export const BalanceIcon = { cashback: <Wallet size={16} aria-hidden="true" />, coins: <CoinGlyph />, xp: <Zap size={16} aria-hidden="true" /> };

export function Chip({ kind, value, small }: { kind: "cashback" | "coins" | "xp"; value: string; small?: boolean }) {
  const name = { cashback: "Cashback", coins: "Avatar Coins", xp: "XP" }[kind];
  return (
    <span className="sp-chip" data-kind={kind} data-small={small} aria-label={`${name}: ${value}`}>
      {BalanceIcon[kind]}<span>{value}</span>
    </span>
  );
}

/** Avatar de una persona (busto) con aro de nivel opcional. */
export function PersonAvatar({ id, size = 48, ring = false, status = false }: { id: string; size?: number; ring?: boolean; status?: boolean }) {
  const { state } = useApp();
  const u = state.users[id];
  const p = PEOPLE.find((x) => x.id === id)!;
  return (
    <span className="sp-pa" data-ring={ring} style={{ width: size, height: size }}>
      <Avatar cfg={u.avatar} mode="bust" size={size} label={`Avatar de ${p.name}`} />
      {status && u.checkIn && u.visible && <span className="sp-dot" aria-label="Presente en un bar" />}
    </span>
  );
}

const SKY = (h: number) => [`hsl(${h} 52% 14%)`, `hsl(${(h + 34) % 360} 64% 34%)`, `hsl(${(h + 70) % 360} 78% 58%)`];
/** Portada de un bar: imagen del repo si existe; si no, ilustración generada por categoría. */
export function BarCover({ b, className = "" }: { b: Bar; className?: string }) {
  if (b.cover) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className={`sp-cover ${className}`} src={b.cover} alt="" loading="lazy" />;
  }
  const [c0, c1, c2] = SKY(b.hue);
  const id = `cv-${b.id}`;
  return (
    <svg className={`sp-cover ${className}`} viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c0} /><stop offset=".62" stopColor={c1} /><stop offset="1" stopColor={c2} /></linearGradient></defs>
      <rect width="400" height="220" fill={`url(#${id})`} />
      {(b.cat === "Playa" || b.cat === "Rooftop") && <circle cx="300" cy="120" r="34" fill="#ffd9a0" opacity=".9" />}
      {(b.cat === "Club" || b.cat === "Cócteles") && [[60, 30], [140, 54], [230, 28], [330, 48], [370, 22], [96, 90]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.8" fill="#fff" opacity=".8" />)}
      {b.cat === "Playa" && <><path d="M0 170 Q100 150 200 170 T400 168 V220 H0Z" fill="rgba(255,255,255,.14)" /><path d="M60 170 V100 M60 100 Q40 96 24 108 M60 100 Q80 92 96 104 M60 100 Q58 84 70 76" stroke="#0e0b12" strokeWidth="4" fill="none" strokeLinecap="round" /></>}
      {b.cat === "Rooftop" && <path d="M0 170 H40 V120 H80 V150 H120 V96 H170 V140 H220 V110 H260 V160 H320 V126 H360 V150 H400 V220 H0Z" fill="#0e0b12" opacity=".9" />}
      {b.cat === "Música en vivo" && <><path d="M0 190 H400 V220 H0Z" fill="#0e0b12" /><rect x="120" y="120" width="160" height="70" rx="6" fill="#0e0b12" opacity=".92" />{[150, 200, 250].map((x) => <circle key={x} cx={x} cy="150" r="9" fill={c2} opacity=".9" />)}</>}
      {b.cat === "Club" && <><path d="M0 200 H400 V220 H0Z" fill="#0e0b12" />{[80, 160, 240, 320].map((x, i) => <path key={x} d={`M${x} 0 L${x - 36 + i * 8} 190 L${x + 36 + i * 8} 190Z`} fill="#fff" opacity=".07" />)}</>}
      {b.cat === "Cócteles" && <><path d="M0 188 H400 V220 H0Z" fill="#0e0b12" />{[90, 160, 230, 300].map((x, i) => <g key={x} fill="#0e0b12" opacity=".85"><rect x={x} y={150 - (i % 2) * 18} width="18" height={40 + (i % 2) * 18} rx="4" /><rect x={x + 5} y={134 - (i % 2) * 18} width="8" height="18" rx="2" /></g>)}</>}
      {b.cat === "Cervecería" && <><path d="M0 188 H400 V220 H0Z" fill="#0e0b12" />{[110, 150, 190, 230, 270].map((x) => <rect key={x} x={x} y="120" width="10" height="46" rx="3" fill="#e8b84a" opacity=".9" />)}<rect x="96" y="112" width="190" height="10" rx="4" fill="#0e0b12" /></>}
    </svg>
  );
}
export const barOf = bar;

export function ScreenHeader({ title, onBack, right, sub }: { title: string; onBack?: () => void; right?: ReactNode; sub?: string }) {
  return (
    <header className="sp-sh">
      {onBack ? <button className="sp-icon-btn" onClick={onBack} aria-label="Volver"><ChevronLeft size={22} aria-hidden="true" /></button> : <span className="sp-sh-gap" />}
      <div className="sp-sh-t"><h1 className="sp-h1">{title}</h1>{sub && <p className="sp-muted sp-sm">{sub}</p>}</div>
      <div className="sp-sh-r">{right}</div>
    </header>
  );
}
export const fmtWhen = (iso: string) => {
  const [d, t] = iso.split("T");
  const [y, m, day] = d.split("-").map(Number);
  const [hh, mm] = t.split(":").map(Number);
  const wd = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"][new Date(y, m - 1, day).getDay()];
  const mon = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"][m - 1];
  return `${wd} ${day} ${mon} · ${hh % 12 || 12}:${String(mm).padStart(2, "0")} ${hh >= 12 ? "pm" : "am"}`;
};
