import { useId, type ReactNode } from "react"
import { assetFor, partColor, type AvatarConfig, type Slot } from "./avatar-parts"

/** Oscurece (<0) o aclara (>0) un hex. */
export function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, "0")).join("")}`;
}

const INK = "#2a1a1d";
const BUILD = [0.8, 0.88, 0.95, 1, 1.06, 1.13, 1.21, 1.3, 1.4, 1.5];
const cap = (v: number) =>
  `M61 80 C${58 - v * 0.6} ${44 - v * 0.4} 78 ${30 - v} 100 ${30 - v} C122 ${30 - v} ${142 + v * 0.6} ${44 - v * 0.4} 139 80 C136 64 128 56 114 54 C104 60 92 60 84 56 C74 58 66 66 61 80 Z`;

const EXPR: Record<string, { mouth?: string; open?: boolean; ellipse?: boolean; brow: [number, number]; eye?: "wink" | "half"; tongue?: boolean; blush?: boolean }> = {
  happy: { mouth: "M88 98 Q100 112 112 98", brow: [0, 0] },
  smile: { mouth: "M90 99 Q100 106 110 99", brow: [0, 0] },
  laugh: { mouth: "M86 96 Q100 121 114 96 Z", open: true, brow: [-2, -2] },
  smirk: { mouth: "M90 101 Q102 104 112 96", brow: [0, -3] },
  neutral: { mouth: "M91 101 H109", brow: [0, 0] },
  wow: { ellipse: true, brow: [-4, -4] },
  wink: { mouth: "M89 98 Q100 109 111 98", brow: [0, -2], eye: "wink" },
  cool: { mouth: "M90 100 Q100 104 110 100", brow: [2, 2], eye: "half" },
  shy: { mouth: "M93 101 Q100 104 107 101", brow: [-3, -3], blush: true },
  tongue: { mouth: "M89 98 Q100 110 111 98", brow: [-1, -1], tongue: true },
};

type Props = { cfg: AvatarConfig };

/** Capa gráfica: si hay un PNG registrado (CSV definitivo) lo usa; si no, dibuja el SVG provisional. */
function Layer({ cfg, slot, children }: Props & { slot: Slot; children: ReactNode }) {
  const a = assetFor(slot, cfg[slot], cfg.base);
  return a ? <image href={a.png} x="0" y="0" width="200" height="340" preserveAspectRatio="xMidYMid meet" data-asset={`${slot}:${cfg[slot]}`} /> : <>{children}</>;
}

function HairBack({ cfg }: Props) {
  const c = partColor("hairColor", cfg.hairColor);
  const d = shade(c, -0.25);
  const s = cfg.hairStyle;
  if (assetFor("hairStyle", cfg.hairStyle, cfg.base)) return null;
  return (
    <>
      {s === "afro" && <ellipse cx="100" cy="60" rx="54" ry="52" fill={c} />}
      {s === "long" && <path d="M58 70 C46 110 50 160 60 178 L100 170 L140 178 C150 160 154 110 142 70 Z" fill={c} />}
      {s === "bob" && <path d="M56 66 C44 96 50 124 62 128 L138 128 C150 124 156 96 144 66 Z" fill={c} />}
      {s === "pony" && <path d="M128 50 C160 56 170 96 150 150 C146 160 138 156 140 144 C150 110 144 84 126 70 Z" fill={c} stroke={d} strokeWidth="1" />}
      {s === "braids" && [0, 1, 2, 3].map((i) => <g key={i}><circle cx={58 - i * 1.5} cy={88 + i * 17} r="8" fill={c} stroke={d} /><circle cx={142 + i * 1.5} cy={88 + i * 17} r="8" fill={c} stroke={d} /></g>)}
    </>
  );
}
function HairFront({ cfg }: Props) {
  const c = partColor("hairColor", cfg.hairColor);
  const d = shade(c, -0.28);
  const s = cfg.hairStyle;
  return (
    <Layer cfg={cfg} slot="hairStyle">
      {s === "buzz" && <path d={cap(-2)} fill={c} opacity=".8" />}
      {s === "short" && <path d={cap(2)} fill={c} />}
      {s === "undercut" && <><path d={cap(7)} fill={c} /><path d="M61 80 L62 62 L66 66 Z M139 80 L138 62 L134 66 Z" fill={d} /></>}
      {s === "quiff" && <><path d={cap(12)} fill={c} /><path d="M70 50 C84 24 126 24 136 48 C122 40 96 38 70 50Z" fill={shade(c, 0.12)} /></>}
      {s === "waves" && <><path d={cap(8)} fill={c} /><path d="M61 80 C60 60 70 54 84 52 C80 64 72 70 61 80Z M139 80 C140 60 130 54 116 52 C120 64 128 70 139 80Z" fill={c} /></>}
      {s === "curls" && [[68, 52], [82, 40], [100, 36], [118, 40], [132, 52], [62, 68], [138, 68], [90, 52], [110, 52]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="12" fill={c} stroke={d} strokeWidth=".8" />)}
      {s === "afro" && <path d={cap(4)} fill={c} />}
      {s === "long" && <><path d={cap(4)} fill={c} /><path d="M61 80 C58 100 58 124 60 150 L68 150 C66 120 66 100 70 74Z M139 80 C142 100 142 124 140 150 L132 150 C134 120 134 100 130 74Z" fill={c} /></>}
      {s === "bob" && <><path d={cap(4)} fill={c} /><path d="M60 80 C58 96 58 110 62 122 L72 122 C68 106 68 90 72 70Z M140 80 C142 96 142 110 138 122 L128 122 C132 106 132 90 128 70Z" fill={c} /></>}
      {s === "bun" && <><path d={cap(2)} fill={c} /><circle cx="100" cy="22" r="14" fill={c} stroke={d} /></>}
      {s === "pony" && <path d={cap(4)} fill={c} />}
      {s === "braids" && <path d={cap(4)} fill={c} />}
    </Layer>
  );
}

function Hat({ cfg }: Props) {
  const h = cfg.hat;
  const col: Record<string, string> = { cap: "#741f2c", beanie: "#4b4a5c", bucket: "#d9cdb4", fedora: "#3b2c25", headband: "#d0a02a", cowboy: "#8a5a32", visor: "#efece5", bandana: "#b4344a", tophat: "#17151a" };
  const c = col[h] ?? "#444";
  const d = shade(c, -0.3);
  return (
    <Layer cfg={cfg} slot="hat">
      {h === "cap" && <><path d="M60 62 C58 26 142 26 140 62 C120 56 80 56 60 62Z" fill={c} /><path d="M96 58 Q130 54 156 66 Q130 70 96 66Z" fill={d} /></>}
      {h === "beanie" && <><path d="M60 62 C56 20 144 20 140 62Z" fill={c} /><rect x="58" y="54" width="84" height="12" rx="5" fill={d} /><circle cx="100" cy="20" r="7" fill={shade(c, 0.2)} /></>}
      {h === "bucket" && <><path d="M64 58 C64 28 136 28 136 58Z" fill={c} /><ellipse cx="100" cy="58" rx="52" ry="9" fill={shade(c, -0.12)} /></>}
      {h === "fedora" && <><path d="M72 56 C72 26 128 26 128 56Z" fill={c} /><rect x="72" y="46" width="56" height="8" fill="#d0a02a" /><ellipse cx="100" cy="57" rx="50" ry="8" fill={d} /></>}
      {h === "headband" && <rect x="60" y="50" width="80" height="10" rx="4" fill={c} />}
      {h === "cowboy" && <><path d="M72 54 C70 24 130 24 128 54Z" fill={c} /><path d="M38 52 Q64 66 100 62 Q136 66 162 52 Q150 72 100 70 Q50 72 38 52Z" fill={d} /></>}
      {h === "visor" && <><rect x="60" y="48" width="80" height="8" rx="4" fill={c} /><path d="M92 52 Q130 52 156 64 Q128 66 92 60Z" fill={d} /></>}
      {h === "bandana" && <><path d="M60 62 C58 32 142 32 140 62 C120 54 80 54 60 62Z" fill={c} /><path d="M136 52 L156 44 L152 64Z" fill={d} /></>}
      {h === "tophat" && <><rect x="74" y="-6" width="52" height="54" rx="4" fill={c} /><rect x="74" y="34" width="52" height="8" fill="#a43849" /><ellipse cx="100" cy="50" rx="46" ry="7" fill={shade(c, 0.08)} /></>}
    </Layer>
  );
}

function Glasses({ cfg }: Props) {
  const g = cfg.glasses;
  const L = 86, R = 114, y = 79;
  const f: Record<string, string> = { round: "#1b1b1f", square: "#1b1b1f", aviator: "#d5a84b", cateye: "#a43849", shades: "#111", wayfarer: "#1b1b1f", hex: "#7b5cff", rimless: "#cfd3d9", visor: "#7b5cff" };
  const c = f[g] ?? "#111";
  const lens = (shape: ReactNode, fill = "#bfe4ff", op = 0.18) => shape && <g fill={fill} fillOpacity={op} stroke={c} strokeWidth="2.4">{shape}</g>;
  return (
    <Layer cfg={cfg} slot="glasses">
      {g === "round" && lens(<><circle cx={L} cy={y} r="10" /><circle cx={R} cy={y} r="10" /><path d={`M${L + 10} ${y} H${R - 10}`} fill="none" /></>)}
      {g === "square" && lens(<><rect x={L - 10} y={y - 8} width="20" height="16" rx="3" /><rect x={R - 10} y={y - 8} width="20" height="16" rx="3" /><path d={`M${L + 10} ${y - 2} H${R - 10}`} fill="none" /></>)}
      {g === "aviator" && lens(<><path d={`M${L - 11} ${y - 7} H${L + 10} Q${L + 10} ${y + 12} ${L - 2} ${y + 11} Q${L - 11} ${y + 8} ${L - 11} ${y - 7}Z`} /><path d={`M${R + 11} ${y - 7} H${R - 10} Q${R - 10} ${y + 12} ${R + 2} ${y + 11} Q${R + 11} ${y + 8} ${R + 11} ${y - 7}Z`} /></>, "#7a5a1f", 0.55)}
      {g === "cateye" && lens(<><path d={`M${L - 11} ${y - 4} Q${L - 4} ${y - 12} ${L + 10} ${y - 6} Q${L + 10} ${y + 10} ${L - 2} ${y + 9} Q${L - 11} ${y + 7} ${L - 11} ${y - 4}Z`} /><path d={`M${R + 11} ${y - 4} Q${R + 4} ${y - 12} ${R - 10} ${y - 6} Q${R - 10} ${y + 10} ${R + 2} ${y + 9} Q${R + 11} ${y + 7} ${R + 11} ${y - 4}Z`} /></>)}
      {g === "shades" && <g fill="#0d0d10" stroke={c} strokeWidth="2"><rect x={L - 11} y={y - 7} width="22" height="15" rx="5" /><rect x={R - 11} y={y - 7} width="22" height="15" rx="5" /><path d={`M${L + 11} ${y - 3} H${R - 11}`} fill="none" /><path d={`M${L - 7} ${y - 3} l6 -2`} stroke="#fff" opacity=".35" /></g>}
      {g === "wayfarer" && <g fill="#bfe4ff" fillOpacity=".15" stroke={c} strokeWidth="3"><path d={`M${L - 12} ${y - 8} H${L + 10} L${L + 8} ${y + 8} H${L - 8}Z`} /><path d={`M${R + 12} ${y - 8} H${R - 10} L${R - 8} ${y + 8} H${R + 8}Z`} /><path d={`M${L + 10} ${y - 5} H${R - 10}`} fill="none" /></g>}
      {g === "hex" && lens(<><polygon points={`${L - 10},${y} ${L - 5},${y - 9} ${L + 5},${y - 9} ${L + 10},${y} ${L + 5},${y + 9} ${L - 5},${y + 9}`} /><polygon points={`${R - 10},${y} ${R - 5},${y - 9} ${R + 5},${y - 9} ${R + 10},${y} ${R + 5},${y + 9} ${R - 5},${y + 9}`} /></>)}
      {g === "rimless" && <g fill="#bfe4ff" fillOpacity=".2" stroke={c} strokeWidth="1.2"><circle cx={L} cy={y} r="10" /><circle cx={R} cy={y} r="10" /></g>}
      {g === "visor" && <rect x="68" y={y - 8} width="64" height="16" rx="8" fill="#7b5cff" fillOpacity=".5" stroke="#cfc2ff" strokeWidth="1.6" />}
    </Layer>
  );
}

function Facial({ cfg }: Props) {
  const hc = partColor("hairColor", cfg.hairColor);
  const c = cfg.hairColor === "white" || cfg.hairColor === "platinum" ? shade(hc, -0.2) : shade(hc, -0.1);
  const f = cfg.facial;
  const mus = "M88 96 Q94 91 100 94 Q106 91 112 96 Q106 101 100 98 Q94 101 88 96Z";
  return (
    <Layer cfg={cfg} slot="facial">
      {f === "stubble" && <path d="M64 92 Q70 126 100 128 Q130 126 136 92 Q128 108 100 110 Q72 108 64 92Z" fill={c} opacity=".38" />}
      {f === "goatee" && <><path d="M90 108 Q100 126 110 108 Q100 113 90 108Z" fill={c} /><path d={mus} fill={c} /></>}
      {f === "beard" && <path d="M62 84 Q62 132 100 135 Q138 132 138 84 Q134 112 116 107 Q100 114 84 107 Q66 112 62 84Z" fill={c} />}
      {f === "mustache" && <path d={mus} fill={c} />}
      {f === "handlebar" && <><path d={mus} fill={c} /><path d="M88 96 Q80 98 80 90 M112 96 Q120 98 120 90" stroke={c} strokeWidth="3" fill="none" strokeLinecap="round" /></>}
      {f === "soul" && <ellipse cx="100" cy="108" rx="4" ry="3.2" fill={c} />}
      {f === "longbeard" && <path d="M62 84 Q60 138 100 160 Q140 138 138 84 Q134 112 116 107 Q100 114 84 107 Q66 112 62 84Z" fill={c} />}
      {f === "strap" && <path d="M64 88 Q68 124 100 128 Q132 124 136 88" stroke={c} strokeWidth="4.5" fill="none" strokeLinecap="round" />}
      {f === "sideburns" && <><rect x="61" y="66" width="6" height="26" rx="3" fill={c} /><rect x="133" y="66" width="6" height="26" rx="3" fill={c} /></>}
    </Layer>
  );
}

function Accessory({ cfg }: Props) {
  const a = cfg.accessory;
  return (
    <Layer cfg={cfg} slot="accessory">
      {a === "chain" && <path d="M82 134 Q100 160 118 134" stroke="#e8b84a" strokeWidth="3" fill="none" />}
      {a === "hoops" && <><circle cx="62" cy="98" r="6" fill="none" stroke="#e8b84a" strokeWidth="2.4" /><circle cx="138" cy="98" r="6" fill="none" stroke="#e8b84a" strokeWidth="2.4" /></>}
      {a === "scarf" && <path d="M76 126 Q100 144 124 126 L126 140 Q100 158 74 140Z M112 140 L120 176 L108 176Z" fill="#c2455a" />}
      {a === "headphones" && <><path d="M60 80 C56 24 144 24 140 80" stroke="#2d2b36" strokeWidth="6" fill="none" /><rect x="52" y="76" width="14" height="26" rx="6" fill="#7b5cff" /><rect x="134" y="76" width="14" height="26" rx="6" fill="#7b5cff" /></>}
      {a === "bowtie" && <path d="M100 136 L84 128 V146 Z M100 136 L116 128 V146 Z" fill="#c2455a" />}
      {a === "pin" && <circle cx="120" cy="156" r="4.5" fill="#a43849" stroke="#f4f1ed" strokeWidth="1.4" />}
      {a === "pearls" && <g fill="#f4f1ed" stroke="#cfc8bf" strokeWidth=".6">{[0, 1, 2, 3, 4, 5, 6].map((i) => <circle key={i} cx={84 + i * 5.4} cy={136 + Math.sin((i / 6) * Math.PI) * 12} r="3" />)}</g>}
    </Layer>
  );
}

function Shoes({ cfg, x, w }: Props & { x: number; w: number }) {
  const s = cfg.shoes;
  const skin = partColor("skin", cfg.skin);
  const left = x < 100;
  const cx = x + (left ? -3 : 3);
  const draw = (fill: string, h = 14, y = 298, extra?: ReactNode, round = 9) => (
    <g>
      <rect x={cx - w / 2 - 3} y={y} width={w + 8} height={h} rx={round} fill={fill} />
      {extra}
    </g>
  );
  return (
    <>
      {s === "sneakers" && draw("#f4f1ed", 14, 298, <rect x={cx - w / 2 - 3} y="309" width={w + 8} height="4" rx="2" fill="#741f2c" />)}
      {s === "hightops" && draw("#17151a", 24, 288, <rect x={cx - w / 2 - 3} y="309" width={w + 8} height="4" rx="2" fill="#f4f1ed" />, 8)}
      {s === "boots" && draw("#5a3b26", 28, 284, <rect x={cx - w / 2 - 3} y="309" width={w + 8} height="5" rx="2" fill="#2a1a12" />, 6)}
      {s === "loafers" && draw("#3b2418", 12, 300)}
      {s === "runners" && draw("#7b5cff", 14, 298, <rect x={cx - w / 2 - 3} y="309" width={w + 8} height="4" rx="2" fill="#f4f1ed" />)}
      {s === "sandals" && <><rect x={cx - w / 2 - 1} y="302" width={w + 4} height="12" rx="6" fill={skin} /><rect x={cx - w / 2 - 3} y="311" width={w + 8} height="4" rx="2" fill="#5a3b26" /><path d={`M${cx - w / 2} 304 H${cx + w / 2}`} stroke="#5a3b26" strokeWidth="2.4" /></>}
      {s === "slides" && <><rect x={cx - w / 2 - 3} y="302" width={w + 8} height="12" rx="6" fill={skin} /><rect x={cx - w / 2 - 3} y="299" width={w + 8} height="7" rx="3" fill="#2d2b36" /><rect x={cx - w / 2 - 3} y="311" width={w + 8} height="4" rx="2" fill="#2d2b36" /></>}
      {s === "dress" && draw("#111", 12, 300, undefined, 5)}
      {s === "platform" && draw("#f4f1ed", 22, 292, <rect x={cx - w / 2 - 3} y="304" width={w + 8} height="10" rx="3" fill="#a43849" />, 7)}
      {s === "flipflops" && <><rect x={cx - w / 2 - 1} y="302" width={w + 4} height="12" rx="6" fill={skin} /><rect x={cx - w / 2 - 3} y="311" width={w + 8} height="4" rx="2" fill="#e0674f" /><path d={`M${cx} 302 V310`} stroke="#e0674f" strokeWidth="2.4" /></>}
    </>
  );
}

function Figure({ cfg, uid }: Props & { uid: string }) {
  const f = cfg.base === "f";
  const s = BUILD[Number(cfg.build.slice(1))] ?? 1;
  const HW = 33 * s * (f ? 0.9 : 1);
  const WW = HW * (f ? 0.76 : 0.9);
  const belly = Math.max(0, s - 1.1) * 16 * (f ? 0.8 : 1);
  const skin = partColor("skin", cfg.skin);
  const skinD = shade(skin, -0.16);
  const tc = partColor("topColor", cfg.topColor);
  const pc = partColor("pantsColor", cfg.pantsColor);
  const hc = partColor("hairColor", cfg.hairColor);
  const ec = partColor("eyeColor", cfg.eyeColor);
  const e = EXPR[cfg.expression] ?? EXPR.smile;
  const lipTone = cfg.facial === "beard" || cfg.facial === "longbeard" || cfg.facial === "goatee" ? "#f0c9b8" : INK;
  const sleeveLen = ["hoodie", "jacket", "sweater", "buttonup", "bomber"].includes(cfg.top) ? 216 : ["tank"].includes(cfg.top) ? 0 : 170;
  const AW = 13 * Math.pow(s, 0.8);
  const LC = HW * 0.44;
  const legLen = ["shorts"].includes(cfg.pants) ? 258 : cfg.pants === "bermudas" ? 276 : 300;
  const LW = HW * (cfg.pants === "wide" ? 0.72 : cfg.pants === "leggings" ? 0.46 : cfg.pants === "joggers" ? 0.54 : 0.58);
  const torso = `M${100 - HW} 142 Q${100 - HW} 131 ${100 - HW + 11} 131 L${100 + HW - 11} 131 Q${100 + HW} 131 ${100 + HW} 142 Q${100 + HW + belly} 176 ${100 + WW} 214 L${100 - WW} 214 Q${100 - HW - belly} 176 ${100 - HW} 142Z`;
  const topStyle = cfg.top;
  const collar = shade(tc, topStyle === "polo" || topStyle === "buttonup" ? 0.22 : -0.22);
  return (
    <g>
      <ellipse cx="100" cy="318" rx={HW * 1.5} ry="7" fill="#000" opacity=".28" />
      {/* piernas y pantalón */}
      <Layer cfg={cfg} slot="pants">
        {[-1, 1].map((d) => {
          const x = 100 + d * LC;
          return (
            <g key={d}>
              {legLen < 296 && <rect x={x - LW / 2 + 1} y="240" width={LW - 2} height="62" rx="8" fill={skin} />}
              <rect x={x - LW / 2} y="206" width={LW} height={legLen - 206} rx={cfg.pants === "joggers" ? 11 : 8} fill={pc} />
              {cfg.pants === "ripped" && <rect x={x - LW / 4} y="244" width={LW / 2} height="10" rx="4" fill={skin} opacity=".9" />}
              {cfg.pants === "cargo" && <rect x={x + d * LW * 0.1 - 7} y="246" width="14" height="16" rx="3" fill={shade(pc, -0.18)} />}
              {cfg.pants === "joggers" && <rect x={x - LW / 2} y={legLen - 10} width={LW} height="10" rx="5" fill={shade(pc, -0.25)} />}
              {cfg.pants === "slacks" && <path d={`M${x} 212 V${legLen - 2}`} stroke={shade(pc, -0.3)} strokeWidth="1.4" opacity=".7" />}
            </g>
          );
        })}
        <rect x={100 - WW - 1} y="204" width={WW * 2 + 2} height="26" rx="8" fill={pc} />
        <rect x={100 - WW - 1} y="204" width={WW * 2 + 2} height="6" rx="3" fill={shade(pc, -0.28)} />
      </Layer>
      <Layer cfg={cfg} slot="shoes">
        <Shoes cfg={cfg} x={100 - LC} w={LW} />
        <Shoes cfg={cfg} x={100 + LC} w={LW} />
      </Layer>
      {/* brazos */}
      {[-1, 1].map((d) => (
        <g key={d}>
          <rect x={d < 0 ? 100 - HW - AW + 2 : 100 + HW - 2} y="134" width={AW} height="86" rx={AW / 2} fill={skin} />
          <circle cx={d < 0 ? 100 - HW - AW / 2 + 2 : 100 + HW + AW / 2 - 2} cy="224" r={AW * 0.62} fill={skin} />
        </g>
      ))}
      {/* cuello y torso base */}
      <rect x="89" y="112" width="22" height="26" rx="8" fill={skinD} />
      <Layer cfg={cfg} slot="top">
        <path d={torso} fill={tc} />
        {sleeveLen > 0 && [-1, 1].map((d) => (
          <rect key={d} x={d < 0 ? 100 - HW - AW + 2 : 100 + HW - 2} y="132" width={AW} height={sleeveLen - 132} rx={AW / 2.2} fill={tc} />
        ))}
        {topStyle === "tank" && <path d={`M${100 - HW} 134 L${100 - HW + 14} 134 Q100 160 ${100 + HW - 14} 134 L${100 + HW} 134 L${100 + HW} 142 Q${100 + HW + belly} 176 ${100 + WW} 214 L${100 - WW} 214 Q${100 - HW - belly} 176 ${100 - HW} 142Z`} fill={tc} />}
        {topStyle === "hoodie" && <><path d={`M${100 - 26} 128 Q100 156 ${100 + 26} 128 L${100 + 30} 138 Q100 168 ${100 - 30} 138Z`} fill={collar} /><rect x="92" y="150" width="3" height="26" rx="1.5" fill="#f4f1ed" opacity=".7" /><rect x="105" y="150" width="3" height="26" rx="1.5" fill="#f4f1ed" opacity=".7" /><rect x={100 - WW + 6} y="190" width={WW * 2 - 12} height="16" rx="6" fill={shade(tc, -0.12)} /></>}
        {(topStyle === "polo" || topStyle === "buttonup") && <><path d="M86 130 L100 150 L114 130 L108 128 L100 138 L92 128Z" fill={collar} />{[0, 1, 2, 3].map((i) => <circle key={i} cx="100" cy={158 + i * 14} r="1.8" fill="#f4f1ed" opacity=".8" />)}</>}
        {topStyle === "jacket" && <><path d="M100 132 L100 214" stroke={shade(tc, -0.4)} strokeWidth="2.4" /><path d="M84 130 L100 156 L116 130 L108 128 L100 142 L92 128Z" fill={shade(tc, 0.18)} /></>}
        {topStyle === "sweater" && <><rect x="86" y="126" width="28" height="9" rx="4" fill={shade(tc, 0.16)} /><rect x={100 - WW} y="206" width={WW * 2} height="9" rx="4" fill={shade(tc, 0.16)} /></>}
        {topStyle === "striped" && [0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={100 - HW - belly} y={146 + i * 12} width={HW * 2 + belly * 2} height="5" fill="#f4f1ed" opacity=".85" clipPath={`url(#${uid}-torso)`} />)}
        {topStyle === "vneck" && <path d="M88 130 L100 158 L112 130Z" fill={skinD} />}
        {topStyle === "bomber" && <><rect x={100 - WW} y="206" width={WW * 2} height="10" rx="4" fill={shade(tc, -0.3)} /><path d="M100 134 V214" stroke="#f4f1ed" strokeWidth="1.8" opacity=".7" /><rect x="86" y="126" width="28" height="9" rx="4" fill={shade(tc, -0.3)} /></>}
        {topStyle === "tee" && <path d="M88 130 Q100 142 112 130" stroke={shade(tc, -0.3)} strokeWidth="3" fill="none" />}
        {f && topStyle !== "hoodie" && <path d={`M${100 - WW} 190 Q100 198 ${100 + WW} 190`} stroke={shade(tc, -0.2)} strokeWidth="1" fill="none" opacity=".5" />}
      </Layer>
      <clipPath id={`${uid}-torso`}><path d={torso} /></clipPath>
      <Accessory cfg={cfg} />
      {/* cabeza */}
      <HairBack cfg={cfg} />
      <circle cx="62" cy="86" r="7" fill={skin} /><circle cx="138" cy="86" r="7" fill={skin} />
      <ellipse cx="100" cy="80" rx={f ? 37 : 39} ry={f ? 42 : 43} fill={skin} />
      <path d="M62 94 Q70 124 100 126 Q130 124 138 94" fill={shade(skin, -0.05)} opacity=".35" />
      {(e.blush || f) && <><ellipse cx="76" cy="95" rx="6" ry="3.5" fill="#e07a8a" opacity={e.blush ? 0.5 : 0.22} /><ellipse cx="124" cy="95" rx="6" ry="3.5" fill="#e07a8a" opacity={e.blush ? 0.5 : 0.22} /></>}
      {/* cejas */}
      <g stroke={shade(hc, -0.2)} strokeWidth={f ? 2.4 : 3.2} strokeLinecap="round" fill="none">
        <path d={`M76 ${67 + e.brow[0]} Q86 ${63 + e.brow[0]} 95 ${67 + e.brow[0]}`} />
        <path d={`M105 ${67 + e.brow[1]} Q114 ${63 + e.brow[1]} 124 ${67 + e.brow[1]}`} />
      </g>
      {/* ojos */}
      {[86, 114].map((x, i) => {
        const wink = e.eye === "wink" && i === 1;
        return wink ? (
          <path key={x} d={`M${x - 6} 79 Q${x} 74 ${x + 6} 79`} stroke={INK} strokeWidth="2.6" fill="none" strokeLinecap="round" />
        ) : (
          <g key={x}>
            <ellipse cx={x} cy="79" rx="6.6" ry={e.ellipse ? 8.4 : 7} fill="#fff" />
            <circle cx={x} cy="79.5" r="4.2" fill={ec} />
            <circle cx={x} cy="79.5" r="2" fill="#111" />
            <circle cx={x + 1.6} cy="77.6" r="1.2" fill="#fff" />
            {e.eye === "half" && <path d={`M${x - 7.4} 72 H${x + 7.4} V78 H${x - 7.4}Z`} fill={skin} />}
            {f && <path d={`M${x + (i ? 5 : -5)} 73 l${i ? 4 : -4} -3`} stroke={INK} strokeWidth="1.8" strokeLinecap="round" />}
          </g>
        );
      })}
      <path d="M98 85 Q95 93 100 94 Q103 94 103 92" stroke={shade(skin, -0.28)} strokeWidth="2" fill="none" strokeLinecap="round" />
      <Facial cfg={cfg} />
      {/* boca */}
      <Layer cfg={cfg} slot="expression">
        {e.ellipse ? <ellipse cx="100" cy="104" rx="4.4" ry="5.6" fill="#3a1218" /> : e.open ? (
          <><path d={e.mouth} fill="#3a1218" stroke={lipTone} strokeWidth="1.5" strokeLinejoin="round" /><path d="M90 98 Q100 104 110 98 L108 101 Q100 106 92 101Z" fill="#fff" /></>
        ) : (
          <>
            <path d={e.mouth} stroke={lipTone} strokeWidth={f ? 3 : 2.6} fill="none" strokeLinecap="round" />
            {e.tongue && <path d="M98 105 Q100 116 107 108 Q104 104 98 105Z" fill="#e0677a" />}
          </>
        )}
      </Layer>
      <HairFront cfg={cfg} />
      <Glasses cfg={cfg} />
      <Hat cfg={cfg} />
    </g>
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

export function Avatar({ cfg, mode = "full", size = 96, stage = 0, className = "", label }: { cfg: AvatarConfig; mode?: "full" | "bust"; size?: number; stage?: number; className?: string; label?: string }) {
  const id = useId().replace(/:/g, "");
  const bust = mode === "bust";
  const w = bust ? size : size * (200 / 340);
  return (
    <div className={`sp-av ${bust ? "sp-av-bust" : ""} ${className}`} data-frame={cfg.frame} data-anim={cfg.animation} style={{ width: w, height: size }}>
      <svg viewBox={bust ? "34 6 132 132" : "0 -12 200 340"} width="100%" height="100%" role="img" aria-label={label ?? "Avatar"} overflow="visible">
        {!bust && <StageAura stage={stage} id={id} />}
        <g className="sp-fig"><Figure cfg={cfg} uid={id} /></g>
      </svg>
    </div>
  );
}
