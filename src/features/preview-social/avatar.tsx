import { useId } from "react";
import { assetFor, partColor, type AvatarConfig, type Slot } from "./avatar-parts";

/**
 * Renderizador del avatar por capas. Los dibujos definitivos llegarán como PNG (CSV de metadatos + imágenes, ver
 * `registerAvatarAssets`). Mientras una pieza no tenga PNG, la capa queda vacía y el avatar muestra solo un marcador
 * neutro: silueta tintada con el tono de piel y el color de camisa elegidos. Cada selección cambia el marcador
 * (atributos `data-*`) y el nombre de la pieza se ve en el editor.
 */

/** Orden de las capas, de atrás hacia adelante. */
const LAYER_ORDER: Slot[] = ["hairStyle", "pants", "shoes", "top", "accessory", "facial", "expression", "glasses", "hat", "frame"];

/** Oscurece (<0) o aclara (>0) un hex. */
export function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, "0")).join("")}`;
}

function Layer({ cfg, slot }: { cfg: AvatarConfig; slot: Slot }) {
  const a = assetFor(slot, cfg[slot], cfg.base);
  return (
    <g data-slot={slot} data-value={cfg[slot]}>
      {a && <image href={a.png} x="0" y="0" width="200" height="340" preserveAspectRatio="xMidYMid meet" data-asset={`${slot}:${cfg[slot]}`} />}
    </g>
  );
}

/** Silueta neutra: solo forma y color, sin rasgos ni prendas dibujadas. */
function Placeholder({ cfg }: { cfg: AvatarConfig }) {
  const skin = partColor("skin", cfg.skin, "#e0a97c");
  const top = partColor("topColor", cfg.topColor, "#6b6b72");
  const pants = partColor("pantsColor", cfg.pantsColor, "#2c3f68");
  const wide = cfg.base === "f" ? 0.9 : 1;
  return (
    <g aria-hidden="true">
      <ellipse cx="100" cy="318" rx={44 * wide} ry="6" fill="#000" opacity=".25" />
      <rect x={100 - 46 * wide} y="132" width={92 * wide} height="82" rx="26" fill={top} />
      <rect x={100 - 36 * wide} y="208" width="30" height="104" rx="12" fill={pants} />
      <rect x={100 + 6 * wide} y="208" width="30" height="104" rx="12" fill={pants} />
      <rect x="89" y="112" width="22" height="26" rx="8" fill={shade(skin, -0.12)} />
      <circle cx="100" cy="82" r="38" fill={skin} />
    </g>
  );
}

export function Avatar({ cfg, mode = "full", size = 96, stage = 0, className = "", label }: { cfg: AvatarConfig; mode?: "full" | "bust"; size?: number; stage?: number; className?: string; label?: string }) {
  const id = useId().replace(/:/g, "");
  const bust = mode === "bust";
  const w = bust ? size : size * (200 / 340);
  return (
    <div className={`sp-av ${bust ? "sp-av-bust" : ""} ${className}`} data-frame={cfg.frame} data-anim={cfg.animation} style={{ width: w, height: size }}>
      <svg viewBox={bust ? "34 6 132 132" : "0 -12 200 340"} width="100%" height="100%" role="img" aria-label={label ?? "Avatar"} overflow="visible">
        {!bust && <StageAura stage={stage} id={id} />}
        <g className="sp-fig" data-base={cfg.base}>
          <Placeholder cfg={cfg} />
          {LAYER_ORDER.map((slot) => <Layer key={slot} cfg={cfg} slot={slot} />)}
        </g>
      </svg>
    </div>
  );
}

/** Marcas de evolución detrás del personaje. stage: 0 inicial … 4 legendario. */
function StageAura({ stage, id }: { stage: number; id: string }) {
  if (stage <= 0) return null;
  const gold = stage >= 4;
  return (
    <g className="sp-aura" aria-hidden="true">
      <defs>
        <radialGradient id={`${id}-g`} cx="50%" cy="46%" r="50%">
          <stop offset="0" stopColor={gold ? "#f3c85a" : "#8b6cff"} stopOpacity={0.18 + stage * 0.08} />
          <stop offset="1" stopColor="#8b6cff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="100" cy="170" r="150" fill={`url(#${id}-g)`} />
      <circle cx="100" cy="176" r="118" fill="none" stroke={gold ? "#f3c85a" : "#9b82ff"} strokeOpacity=".5" strokeWidth="1.6" strokeDasharray={stage >= 2 ? "2 7" : undefined} className="sp-spin" />
      {stage >= 3 && <circle cx="100" cy="176" r="136" fill="none" stroke="#c9b8ff" strokeOpacity=".32" strokeWidth="1" />}
      {stage >= 2 && [[34, 90], [168, 120], [28, 220], [174, 232], [100, 20]].slice(0, stage + 1).map(([x, y], i) => (
        <path key={i} className="sp-twinkle" style={{ animationDelay: `${i * 0.35}s` }} d={`M${x} ${y - 7} L${x + 2} ${y - 2} L${x + 7} ${y} L${x + 2} ${y + 2} L${x} ${y + 7} L${x - 2} ${y + 2} L${x - 7} ${y} L${x - 2} ${y - 2}Z`} fill={gold ? "#f3c85a" : "#d6caff"} />
      ))}
      {gold && <path d="M40 150 Q30 210 70 262 M160 150 Q170 210 130 262" stroke="#f3c85a" strokeWidth="3" fill="none" strokeLinecap="round" strokeOpacity=".8" strokeDasharray="1 8" />}
    </g>
  );
}

/** Miniatura de una pieza: su PNG si ya se cargó; si no, un recuadro neutro «PNG pendiente». */
export function PieceThumb({ slot, id, base, size = 58 }: { slot: Slot; id: string; base: AvatarConfig["base"]; size?: number }) {
  const a = assetFor(slot, id, base);
  return a ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="sp-thumb" src={a.png} alt="" width={size} height={size} style={{ width: size, height: size }} />
  ) : (
    <span className="sp-thumb sp-thumb-empty" style={{ width: size, height: size }} aria-hidden="true">PNG pendiente</span>
  );
}
