/**
 * Catálogo de piezas del avatar (maqueta ONZA Social). Dos cuerpos base (m/f) con piezas intercambiables por categoría.
 * No hay dibujos incluidos: avatar.tsx muestra una silueta neutra hasta que lleguen los PNG definitivos (CSV + PNG):
 * `registerAvatarAssets(parseAvatarCsv(texto))` reemplaza el dibujo de cualquier pieza sin tocar el editor.
 */
export type Slot =
  | "hairStyle" | "hairColor" | "skin" | "eyeColor" | "expression" | "facial" | "glasses" | "hat"
  | "top" | "topColor" | "pants" | "pantsColor" | "shoes" | "build" | "accessory" | "animation" | "frame";
export type Rarity = "común" | "poco común" | "raro" | "épico" | "legendario";
export type Base = "m" | "f";
export type AvatarConfig = { base: Base } & Record<Slot, string>;
export type PartOption = { id: string; label: string; color?: string; price?: number; rarity?: Rarity; unlockLevel?: number };

/** "id:Etiqueta[:precio[:rareza[:nivel]]]" → opción. Sin precio = gratis. */
const RARITY: Record<string, Rarity> = { c: "común", p: "poco común", r: "raro", e: "épico", l: "legendario" };
function opts(rows: string[]): PartOption[] {
  return rows.map((row) => {
    const [id, label, price, rarity, level] = row.split(":");
    return {
      id, label,
      ...(price ? { price: Number(price) } : {}),
      ...(rarity ? { rarity: RARITY[rarity] } : {}),
      ...(level ? { unlockLevel: Number(level) } : {}),
    };
  });
}
const colors = (rows: [string, string, string][]): PartOption[] => rows.map(([id, label, color]) => ({ id, label, color }));

export const PARTS: Record<Slot, PartOption[]> = {
  hairStyle: opts(["short:Corto", "buzz:Rapado", "undercut:Undercut", "quiff:Tupé", "waves:Ondas", "curls:Rizos", "afro:Afro", "long:Largo", "bob:Bob", "bun:Moño", "pony:Cola alta", "braids:Trenzas"]),
  hairColor: colors([
    ["black", "Negro", "#1b1613"], ["darkbrown", "Castaño oscuro", "#3a271c"], ["brown", "Castaño", "#5a3b26"], ["caramel", "Caramelo", "#8a5a32"],
    ["blond", "Rubio", "#d1a35b"], ["platinum", "Platino", "#e7d6a4"], ["red", "Pelirrojo", "#a83f26"], ["gray", "Gris", "#9aa0a6"],
    ["white", "Blanco", "#e8e8ea"], ["blue", "Azul", "#3b5bdb"], ["violet", "Violeta", "#7b4fd6"], ["pink", "Rosa", "#d8578f"],
  ]),
  skin: colors([
    ["s1", "Porcelana", "#fde3cf"], ["s2", "Claro", "#f6cfae"], ["s3", "Beige", "#eab98f"], ["s4", "Trigo", "#e0a97c"], ["s5", "Dorado", "#d99f6f"], ["s6", "Canela", "#c28458"],
    ["s7", "Caramelo", "#a96a43"], ["s8", "Bronce", "#8c5232"], ["s9", "Cacao", "#6f3d24"], ["s10", "Ébano", "#5a2f1b"], ["s11", "Nuez", "#43210f"], ["s12", "Rosado", "#f0c2b0"],
  ]),
  eyeColor: colors([
    ["brown", "Marrón", "#5a3418"], ["light", "Café claro", "#8b5a2b"], ["hazel", "Avellana", "#8a6b2f"], ["green", "Verde", "#3f7d4e"], ["blue", "Azul", "#3f72c4"],
    ["gray", "Gris", "#7d8a96"], ["black", "Negro", "#1c1c1c"], ["amber", "Ámbar", "#b8761f"], ["violet", "Violeta", "#7a56c9"], ["sky", "Celeste", "#6cb7e6"],
  ]),
  expression: opts(["happy:Feliz", "smile:Sonrisa", "laugh:Risa", "smirk:Pícaro", "neutral:Neutral", "wow:Asombro", "wink:Guiño", "cool:Confiado", "shy:Tímido", "tongue:Travieso"]),
  facial: opts(["none:Sin vello", "stubble:Rastrojo", "goatee:Candado", "beard:Barba", "mustache:Bigote", "handlebar:Manubrio", "soul:Mosca", "longbeard:Barba larga", "strap:Chinstrap", "sideburns:Patillas"]),
  glasses: opts(["none:Sin lentes", "round:Redondos", "square:Cuadrados", "aviator:Aviador:240:r", "cateye:Ojo de gato:160:p", "shades:Oscuros:180:p", "wayfarer:Wayfarer", "hex:Hexagonales:140:p", "rimless:Sin marco", "visor:Visor neón:520:e:6"]),
  hat: opts(["none:Sin sombrero", "cap:Gorra", "beanie:Gorro", "bucket:Bucket", "fedora:Fedora:220:p", "headband:Cinta", "cowboy:Sombrero vaquero:320:e", "visor:Visera", "bandana:Bandana:90:c", "tophat:Chistera:450:e:6"]),
  top: opts(["tee:Camiseta", "polo:Polo", "hoodie:Hoodie", "tank:Camiseta sin mangas", "buttonup:Camisa", "jacket:Chaqueta:280:r", "sweater:Suéter", "striped:Rayas:120:c", "vneck:Cuello en V", "bomber:Bomber:400:e:4"]),
  topColor: colors([
    ["wine", "Vino ONZA", "#741f2c"], ["black", "Negro", "#1b1a20"], ["white", "Hueso", "#efece5"], ["violet", "Violeta", "#6b4fd8"], ["navy", "Marino", "#1f2f5a"], ["forest", "Bosque", "#2f5d46"],
    ["mustard", "Mostaza", "#d0a02a"], ["coral", "Coral", "#e0674f"], ["teal", "Turquesa", "#2c8a8a"], ["gray", "Gris", "#6b6b72"], ["sand", "Arena", "#cdb592"], ["pink", "Rosa", "#d9729b"],
  ]),
  pants: opts(["jeans:Jeans", "chinos:Chinos", "shorts:Shorts", "joggers:Joggers", "cargo:Cargo", "slacks:Pantalón de vestir", "ripped:Rotos:110:c", "leggings:Leggings", "bermudas:Bermudas", "wide:Anchos"]),
  pantsColor: colors([
    ["indigo", "Índigo", "#2c3f68"], ["black", "Negro", "#1a1a1d"], ["gray", "Gris", "#4b5563"], ["khaki", "Caqui", "#b99a6b"], ["offwhite", "Crudo", "#f0ece4"],
    ["wine", "Vino", "#6a2230"], ["olive", "Oliva", "#4f6a3d"], ["taupe", "Topo", "#8a7a64"], ["navy", "Marino", "#2a2d55"], ["brown", "Café", "#7b5d3a"],
  ]),
  shoes: opts(["sneakers:Tenis", "hightops:Botines altos:260:r", "boots:Botas", "loafers:Mocasines", "runners:Runners", "sandals:Sandalias", "slides:Chancletas deportivas", "dress:Zapato de vestir", "platform:Plataforma:300:r", "flipflops:Chancletas"]),
  build: opts(["b0:Muy delgado", "b1:Delgado", "b2:Esbelto", "b3:Atlético ligero", "b4:Promedio", "b5:Atlético", "b6:Fornido", "b7:Robusto", "b8:Corpulento", "b9:Muy corpulento"]),
  accessory: opts(["none:Ninguno", "chain:Cadena:150:p", "hoops:Aros:130:p", "scarf:Bufanda:160:p", "headphones:Audífonos:380:e", "bowtie:Corbatín:200:r", "pin:Pin ONZA:90:c", "pearls:Perlas:260:r"]),
  animation: opts(["none:Quieto", "breathe:Respirar:300:p", "bounce:Rebote:450:r", "sway:Vaivén:350:p", "glow:Resplandor:600:e", "float:Flotar:800:e:8"]),
  frame: opts(["none:Sin marco", "ring:Aro simple:200:p", "gold:Marco dorado:700:e", "violet:Aura violeta:500:r", "neon:Neón vino:900:e:6", "laurel:Laurel legendario:1500:l:15"]),
};

/** Cada categoría con su etiqueta, grupo y orden en el editor. */
export const SLOT_LABEL: Record<Slot, string> = {
  hairStyle: "Peinado", hairColor: "Color de cabello", skin: "Tono de piel", eyeColor: "Color de ojos", expression: "Expresión", facial: "Barba y bigote",
  glasses: "Lentes", hat: "Sombrero", top: "Camisa", topColor: "Color de camisa", pants: "Pantalón", pantsColor: "Color de pantalón", shoes: "Zapatos",
  build: "Complexión", accessory: "Accesorio", animation: "Animación", frame: "Marco",
};
export const EDITOR_GROUPS: { id: string; label: string; slots: Slot[] }[] = [
  { id: "cuerpo", label: "Cuerpo", slots: ["skin", "build"] },
  { id: "rostro", label: "Rostro", slots: ["expression", "eyeColor", "facial", "glasses"] },
  { id: "cabello", label: "Cabello", slots: ["hairStyle", "hairColor", "hat"] },
  { id: "ropa", label: "Ropa", slots: ["top", "topColor", "pants", "pantsColor", "shoes"] },
  { id: "extras", label: "Extras", slots: ["accessory", "animation", "frame"] },
];

export const part = (slot: Slot, id: string): PartOption | undefined => PARTS[slot].find((o) => o.id === id);
export const partColor = (slot: Slot, id: string, fallback = "#888") => part(slot, id)?.color ?? fallback;
export const isFree = (slot: Slot, id: string) => !part(slot, id)?.price;
/** Clave estable de una pieza premium (tienda, inventario, CSV). */
export const itemKey = (slot: Slot, id: string) => `${slot}:${id}`;

export const DEFAULT_AVATAR: Record<Base, AvatarConfig> = {
  m: { base: "m", hairStyle: "short", hairColor: "darkbrown", skin: "s5", eyeColor: "brown", expression: "smile", facial: "stubble", glasses: "none", hat: "none", top: "tee", topColor: "violet", pants: "jeans", pantsColor: "indigo", shoes: "sneakers", build: "b4", accessory: "none", animation: "none", frame: "none" },
  f: { base: "f", hairStyle: "waves", hairColor: "caramel", skin: "s4", eyeColor: "hazel", expression: "smile", facial: "none", glasses: "none", hat: "none", top: "vneck", topColor: "wine", pants: "jeans", pantsColor: "black", shoes: "sneakers", build: "b3", accessory: "none", animation: "none", frame: "none" },
};

/** ¿Está la pieza disponible para este usuario? Gratis, o ya comprada. */
export const isUsable = (slot: Slot, id: string, owned: readonly string[]) => isFree(slot, id) || owned.includes(itemKey(slot, id));

// ---------------------------------------------------------------------------
// Estructura para sustituir gráficos: CSV de metadatos + PNG.
// Columnas: slot,id,label,base,layer,png,rarity,price,unlock_level   (png = ruta/URL; base = m | f | both)
// ---------------------------------------------------------------------------
export type AvatarAsset = { slot: Slot; id: string; base: Base | "both"; png: string; label?: string; rarity?: Rarity; price?: number; unlockLevel?: number };
const assets = new Map<string, AvatarAsset>();
const SLOTS = Object.keys(PARTS) as Slot[];

export function parseAvatarCsv(text: string): AvatarAsset[] {
  const [head, ...rows] = text.trim().split(/\r?\n/);
  const cols = head.split(",").map((c) => c.trim().toLowerCase());
  const out: AvatarAsset[] = [];
  for (const row of rows) {
    const cells = row.split(",").map((c) => c.trim());
    const get = (name: string) => cells[cols.indexOf(name)] ?? "";
    const slot = get("slot") as Slot;
    if (!SLOTS.includes(slot) || !get("id") || !get("png")) continue; // fila inválida: se ignora, nunca rompe el editor
    const base = (get("base") || "both") as Base | "both";
    out.push({
      slot, id: get("id"), base: base === "m" || base === "f" ? base : "both", png: get("png"),
      ...(get("label") ? { label: get("label") } : {}),
      ...(RARITY[get("rarity")[0] ?? ""] ? { rarity: RARITY[get("rarity")[0]] } : {}),
      ...(get("price") ? { price: Number(get("price")) } : {}),
      ...(get("unlock_level") ? { unlockLevel: Number(get("unlock_level")) } : {}),
    });
  }
  return out;
}
export function registerAvatarAssets(list: AvatarAsset[]) {
  for (const a of list) {
    assets.set(`${a.slot}:${a.id}:${a.base}`, a);
    const known = part(a.slot, a.id);
    if (known) Object.assign(known, { label: a.label ?? known.label, price: a.price ?? known.price, rarity: a.rarity ?? known.rarity, unlockLevel: a.unlockLevel ?? known.unlockLevel });
    else PARTS[a.slot].push({ id: a.id, label: a.label ?? a.id, price: a.price, rarity: a.rarity, unlockLevel: a.unlockLevel });
  }
}
export const assetFor = (slot: Slot, id: string, base: Base) => assets.get(`${slot}:${id}:${base}`) ?? assets.get(`${slot}:${id}:both`);
export const clearAvatarAssets = () => assets.clear();
