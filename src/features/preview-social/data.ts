/** Datos ficticios de ONZA Social. Ningún bar, persona ni precio es real ni está asociado a ONZA. */
import { DEFAULT_AVATAR, type AvatarConfig } from "./avatar-parts"

export type Category = "Cócteles" | "Cervecería" | "Rooftop" | "Playa" | "Música en vivo" | "Club";
export const CATEGORIES: Category[] = ["Cócteles", "Cervecería", "Rooftop", "Playa", "Música en vivo", "Club"];
export const ZONES = ["Tamarindo", "Nosara", "Playa del Coco", "Liberia", "Flamingo"] as const;
export type Zone = (typeof ZONES)[number];

export type Product = { id: string; name: string; kind: string; alcohol: boolean; price: number; img: string; desc: string; drink?: boolean };
export const PRODUCTS: Product[] = [
  { id: "p-spritz", name: "Spritz de guayaba", kind: "Cóctel", alcohol: true, price: 4200, img: "cocktail", desc: "Guayaba, espumoso y naranja amarga." },
  { id: "p-mojito", name: "Mojito de piña", kind: "Cóctel", alcohol: true, price: 4600, img: "highball", desc: "Ron blanco, piña asada, hierbabuena." },
  { id: "p-margarita", name: "Margarita de tamarindo", kind: "Cóctel", alcohol: true, price: 4800, img: "cocktail", desc: "Tequila, tamarindo y borde de sal ahumada." },
  { id: "p-negroni", name: "Negroni tropical", kind: "Cóctel", alcohol: true, price: 5200, img: "shot", desc: "Ginebra, vermut y cáscara de naranja." },
  { id: "p-ipa", name: "IPA de la casa", kind: "Cerveza", alcohol: true, price: 3200, img: "beer", desc: "Lúpulo cítrico, cuerpo ligero." },
  { id: "p-lager", name: "Lager artesanal", kind: "Cerveza", alcohol: true, price: 2600, img: "beer", desc: "Limpia, fría, para cualquier hora." },
  { id: "p-wine", name: "Copa de vino tinto", kind: "Vino", alcohol: true, price: 4000, img: "wine", desc: "Tempranillo joven." },
  { id: "p-gt", name: "Gin & tonic de pepino", kind: "Highball", alcohol: true, price: 4400, img: "highball", desc: "Ginebra, tónica y pepino." },
  { id: "p-shot", name: "Shot de café y ron", kind: "Shot", alcohol: true, price: 2200, img: "shot", desc: "Para brindar con el grupo." },
  { id: "p-virgin", name: "Virgin colada", kind: "Sin alcohol", alcohol: false, price: 3000, img: "soft", desc: "Piña, coco y hielo frappé." },
  { id: "p-limonada", name: "Limonada de hierbabuena", kind: "Sin alcohol", alcohol: false, price: 2000, img: "soft", desc: "Limón, menta y soda." },
  { id: "p-kombucha", name: "Kombucha de jengibre", kind: "Sin alcohol", alcohol: false, price: 2400, img: "soft", desc: "Fermentada, ligera, con burbuja." },
  { id: "p-tabla", name: "Tabla para compartir", kind: "Comida", alcohol: false, price: 6500, img: "food", desc: "Quesos, frutas y pan de la casa.", drink: false },
  { id: "p-nachos", name: "Nachos con frijoles", kind: "Comida", alcohol: false, price: 4200, img: "food", desc: "Para acompañar la ronda.", drink: false },
  { id: "p-gt2", name: "Gin tonic clásico", kind: "Highball", alcohol: true, price: 4400, img: "highball", desc: "Ginebra, tónica y limón." },
];
export const product = (id: string) => PRODUCTS.find((p) => p.id === id);

export type Bar = {
  id: string; name: string; zone: Zone; cat: Category; x: number; y: number; hue: number; cashbackPct: number;
  about: string; cover?: string; open: string; menu: string[];
  /** Slug del local en el catálogo real de ONZA (solo los locales de demostración que ya existen allí). */
  realSlug?: string;
};
const B = (id: string, name: string, zone: Zone, cat: Category, x: number, y: number, hue: number, about: string, cover?: string): Bar => ({
  id, name, zone, cat, x, y, hue, about, cover, cashbackPct: [3, 4, 5, 6][id.length % 4], open: cat === "Club" ? "20:00 – 03:00" : cat === "Cervecería" ? "13:00 – 00:00" : "16:00 – 01:00",
  menu: PRODUCTS.filter((_, i) => (i + id.charCodeAt(1) + id.length) % 3 !== 0 || PRODUCTS[i].kind === "Sin alcohol").map((p) => p.id),
});
export const ZONE_CENTER: Record<Zone, { x: number; y: number }> = { Tamarindo: { x: 335, y: 385 }, Nosara: { x: 250, y: 645 }, "Playa del Coco": { x: 450, y: 180 }, Liberia: { x: 650, y: 360 }, Flamingo: { x: 265, y: 850 } };
const SPREAD = 1.9; // separa los pines de una misma zona para que no se solapen en el mapa
const RAW_BARS: Bar[] = [
  B("casa-selva", "Casa Selva", "Tamarindo", "Cócteles", 330, 330, 268, "Coctelería de autor entre palmeras. Barra larga y patio con hamacas."),
  B("marea-alta", "Marea Alta", "Tamarindo", "Playa", 290, 380, 200, "Pies en la arena, atardeceres y mesas bajas frente al mar."),
  B("salitre", "Salitre Taproom", "Tamarindo", "Cervecería", 360, 405, 38, "Doce grifos locales y tablas para compartir."),
  B("ola-dorada", "La Ola Dorada", "Tamarindo", "Música en vivo", 318, 440, 24, "Bandas en vivo de jueves a domingo."),
  B("tintero", "Tintero Rooftop", "Tamarindo", "Rooftop", 372, 360, 290, "Terraza en el tercer piso con vista a la bahía."),
  B("pez-vela", "Pez Vela Bar", "Tamarindo", "Cervecería", 270, 430, 190, "Cerveza fría y ceviche de la casa."),
  B("luna-llena", "Luna Llena Lounge", "Tamarindo", "Cócteles", 395, 425, 250, "Sillones, velas y coctelería de temporada."),
  B("ceiba", "Ceiba Social", "Nosara", "Cócteles", 250, 590, 280, "Bar de barrio bajo una ceiba centenaria."),
  B("surf-sol", "Surf & Sol", "Nosara", "Playa", 205, 640, 195, "Tablas en la pared y música suave frente al oleaje."),
  B("hoja-verde", "Hoja Verde", "Nosara", "Cócteles", 285, 650, 150, "Cartas con opciones sin alcohol y hierbas del huerto."),
  B("rancho-alto", "Rancho Alto", "Nosara", "Música en vivo", 240, 700, 30, "Peñas y guitarreos en un rancho de madera."),
  B("faro-azul", "Faro Azul", "Playa del Coco", "Playa", 410, 150, 205, "Terraza sobre el muelle con luces cálidas."),
  B("muelle-9", "Muelle 9", "Playa del Coco", "Playa", 450, 190, 215, "Barra de mariscos y cerveza helada."),
  B("brasa-norte", "Brasa Norte", "Playa del Coco", "Rooftop", 470, 130, 12, "Parrilla y cócteles ahumados con vista al puerto."),
  { ...B("club-cero", "Club Cero", "Playa del Coco", "Club", 500, 175, 330, "Pista, DJ residentes y barra iluminada.", "/demo-venues/club-cero-cover.jpg"), realSlug: "club-cero" },
  B("luz-coco", "Luz de Coco", "Playa del Coco", "Cócteles", 430, 230, 310, "Cócteles de coco, ron y especias."),
  { ...B("patio-central", "Patio Central", "Liberia", "Cócteles", 620, 330, 255, "Patio de piedra con mesas largas en el centro.", "/demo-venues/patio-central-cover.jpg"), realSlug: "patio-central" },
  { ...B("sala-norte", "Sala Norte", "Liberia", "Música en vivo", 680, 290, 340, "Sala íntima con escenario y buena acústica.", "/demo-venues/sala-norte-cover.jpg"), realSlug: "sala-norte" },
  B("sabana", "Sabana Taproom", "Liberia", "Cervecería", 720, 360, 40, "Cervecería de galera con mesas de campo."),
  B("calle-real", "Calle Real", "Liberia", "Cócteles", 590, 390, 280, "Esquina clásica con coctelería de barra."),
  B("tierra-seca", "Tierra Seca", "Liberia", "Música en vivo", 650, 430, 20, "Ska, folk y cumbia los viernes."),
  B("isla-perla", "Isla Perla", "Flamingo", "Playa", 215, 800, 192, "Cabaña sobre la playa con camastros."),
  B("brisa-roja", "Brisa Roja", "Flamingo", "Rooftop", 270, 850, 8, "Terraza abierta y vista al horizonte."),
  B("bahia-club", "Bahía Club", "Flamingo", "Club", 320, 800, 300, "Club de playa con sets al amanecer."),
  B("palo-santo", "Palo Santo", "Flamingo", "Cócteles", 245, 905, 270, "Humo de maderas y coctelería lenta."),
];
export const BARS: Bar[] = RAW_BARS.map((b) => { const c = ZONE_CENTER[b.zone]; return { ...b, x: Math.round(c.x + (b.x - c.x) * SPREAD), y: Math.round(c.y + (b.y - c.y) * SPREAD) }; });
export const bar = (id: string) => BARS.find((b) => b.id === id)!;
export const zoneBars = (z: Zone) => BARS.filter((b) => b.zone === z);
/** Producto agotado de forma determinista (demuestra el estado de disponibilidad). */
export const soldOut = (barId: string, productId: string) => (barId.length * 7 + productId.length * 3 + barId.charCodeAt(0)) % 11 === 0;
export const barMenu = (barId: string) => bar(barId).menu.map((id) => product(id)!).filter(Boolean);

export type Person = { id: string; name: string; handle: string; base: "m" | "f"; ageVerified: boolean; bio: string };
export const PEOPLE: Person[] = [
  { id: "valeria", name: "Valeria Mora", handle: "valeria.mora", base: "f", ageVerified: true, bio: "Cazadora de atardeceres y de la mejor margarita." },
  { id: "mateo", name: "Mateo Quesada", handle: "mateo.q", base: "m", ageVerified: true, bio: "Música en vivo primero, el resto después." },
  { id: "sofia", name: "Sofía Rojas", handle: "sofi.rojas", base: "f", ageVerified: true, bio: "Rooftops y charlas largas." },
  { id: "carlos", name: "Carlos Jiménez", handle: "carlos.jm", base: "m", ageVerified: true, bio: "Explorador de barras de barrio." },
  { id: "maria", name: "María Fernanda Solís", handle: "mafe.solis", base: "f", ageVerified: true, bio: "Completé Flamingo. Voy por Nosara." },
  { id: "andres", name: "Andrés Brenes", handle: "andres.b", base: "m", ageVerified: true, bio: "Siempre invito la segunda ronda sin alcohol." },
  { id: "daniela", name: "Daniela Vargas", handle: "dani.v", base: "f", ageVerified: true, bio: "Planes de viernes, siempre con grupo." },
  { id: "tomas", name: "Tomás Araya", handle: "tomas.a", base: "m", ageVerified: false, bio: "Cuenta nueva, edad sin verificar." },
  { id: "luciana", name: "Luciana Pérez", handle: "luci.p", base: "f", ageVerified: true, bio: "Kombucha, vinilos y surf." },
  { id: "diego", name: "Diego Castro", handle: "diego.c", base: "m", ageVerified: true, bio: "Cervecero casero." },
  { id: "camila", name: "Camila Ureña", handle: "cami.u", base: "f", ageVerified: true, bio: "DJ de ocasión." },
  { id: "esteban", name: "Esteban Salas", handle: "este.salas", base: "m", ageVerified: true, bio: "Trivia, tacos y buen humor." },
];
export const PLAYABLE = ["valeria", "mateo", "sofia", "carlos"] as const;
export const person = (id: string) => PEOPLE.find((p) => p.id === id)!;

const av = (base: "m" | "f", over: Partial<AvatarConfig>): AvatarConfig => ({ ...DEFAULT_AVATAR[base], ...over });
export const SEED_AVATARS: Record<string, AvatarConfig> = {
  valeria: av("f", { hairStyle: "waves", hairColor: "caramel", skin: "s4", eyeColor: "hazel", top: "vneck", topColor: "wine", pantsColor: "black" }),
  mateo: av("m", { hairStyle: "quiff", hairColor: "black", skin: "s6", facial: "goatee", glasses: "round", top: "hoodie", topColor: "navy", build: "b5" }),
  sofia: av("f", { hairStyle: "long", hairColor: "darkbrown", skin: "s2", eyeColor: "green", top: "tee", topColor: "coral", pants: "wide", pantsColor: "offwhite", expression: "wink" }),
  carlos: av("m", { hairStyle: "curls", hairColor: "brown", skin: "s8", facial: "beard", top: "polo", topColor: "forest", build: "b6", expression: "happy" }),
  maria: av("f", { hairStyle: "bun", hairColor: "black", skin: "s7", top: "striped", topColor: "navy", pants: "chinos", pantsColor: "khaki", expression: "laugh", accessory: "hoops" }),
  andres: av("m", { hairStyle: "undercut", hairColor: "darkbrown", skin: "s3", facial: "stubble", top: "buttonup", topColor: "sand", pants: "chinos", pantsColor: "olive", build: "b4" }),
  daniela: av("f", { hairStyle: "bob", hairColor: "red", skin: "s1", top: "sweater", topColor: "violet", pants: "jeans", expression: "happy" }),
  tomas: av("m", { hairStyle: "buzz", hairColor: "blond", skin: "s2", top: "tank", topColor: "black", pants: "shorts", expression: "shy", build: "b2" }),
  luciana: av("f", { hairStyle: "pony", hairColor: "blond", skin: "s3", top: "tank", topColor: "teal", pants: "leggings", pantsColor: "gray", expression: "smile" }),
  diego: av("m", { hairStyle: "afro", hairColor: "black", skin: "s10", facial: "longbeard", top: "jacket", topColor: "gray", build: "b7", glasses: "square" }),
  camila: av("f", { hairStyle: "braids", hairColor: "violet", skin: "s5", top: "hoodie", topColor: "black", expression: "cool", glasses: "shades" }),
  esteban: av("m", { hairStyle: "short", hairColor: "caramel", skin: "s4", top: "tee", topColor: "mustard", pants: "bermudas", pantsColor: "brown", expression: "tongue" }),
};

/** Logros (calculados a partir del estado; ninguno premia volumen de alcohol). */
export type Achievement = { id: string; name: string; desc: string; icon: "pin" | "compass" | "gift" | "crown" | "users" | "calendar" | "camera" | "shield" | "star" };
export const ACHIEVEMENTS: Achievement[] = [
  { id: "first-checkin", name: "Primer check-in", desc: "Hacé tu primer check-in en un bar.", icon: "pin" },
  { id: "explorer-5", name: "Explorador", desc: "Desbloqueá 5 bares distintos.", icon: "compass" },
  { id: "explorer-12", name: "Cartógrafo", desc: "Desbloqueá 12 bares distintos.", icon: "compass" },
  { id: "kind", name: "Gesto amable", desc: "Enviá un trago a otra persona.", icon: "gift" },
  { id: "zone", name: "Zona completa", desc: "Desbloqueá todos los bares de una zona.", icon: "crown" },
  { id: "social", name: "Alma social", desc: "Tené 5 amigos en ONZA.", icon: "users" },
  { id: "host", name: "Anfitrión", desc: "Organizá una salida.", icon: "calendar" },
  { id: "story", name: "Momento compartido", desc: "Publicá una historia.", icon: "camera" },
  { id: "responsible", name: "Cierre responsable", desc: "Finalizá tu presencia al irte.", icon: "shield" },
  { id: "level-5", name: "Nivel 5", desc: "Llegá al nivel 5.", icon: "star" },
];

export type Pack = { id: string; coins: number; bonus: number; price: number; tag?: string };
export const PACKS: Pack[] = [
  { id: "c100", coins: 100, bonus: 0, price: 1000 },
  { id: "c500", coins: 500, bonus: 25, price: 4500, tag: "Popular" },
  { id: "c1000", coins: 1000, bonus: 100, price: 8500 },
  { id: "c2500", coins: 2500, bonus: 400, price: 19000, tag: "Mejor valor" },
];

export type PostKind = "presence" | "unlock" | "levelup" | "gift" | "plan" | "drinks";
export type Post = { id: string; kind: PostKind; who: string; barId?: string; ago: string; text: string; ref?: string; level?: number };
export const SEED_POSTS: Post[] = [
  { id: "po-drinks", kind: "drinks", who: "carlos", barId: "salitre", ago: "hace 5 min", text: "", ref: "sh-carlos" },
  { id: "po1", kind: "presence", who: "sofia", barId: "tintero", ago: "hace 12 min", text: "está en Tintero Rooftop", ref: "" },
  { id: "po2", kind: "unlock", who: "carlos", barId: "salitre", ago: "hace 40 min", text: "desbloqueó un nuevo bar: Salitre Taproom" },
  { id: "po3", kind: "levelup", who: "maria", ago: "hace 1 h", text: "acaba de subir al nivel 9", level: 9 },
  { id: "po4", kind: "gift", who: "andres", barId: "casa-selva", ago: "hace 2 h", text: "te envió un trago", ref: "g-seed" },
  { id: "po5", kind: "plan", who: "daniela", barId: "marea-alta", ago: "hace 3 h", text: "organiza «Viernes en Tamarindo»", ref: "plan-seed" },
];

export const TOWN_STORIES = [
  { id: "st-sofia", who: "sofia", barId: "tintero", productId: "p-spritz", ago: "hace 12 min", caption: "Atardecer con vista a la bahía.", video: false },
  { id: "st-carlos", who: "carlos", barId: "salitre", productId: "p-ipa", ago: "hace 38 min", caption: "Nueva IPA de la casa. Aprobada.", video: true },
  { id: "st-maria", who: "maria", barId: "palo-santo", productId: "p-negroni", ago: "hace 1 h", caption: "Humo de madera y buena charla.", video: false },
  { id: "st-andres", who: "andres", barId: "casa-selva", productId: "p-virgin", ago: "hace 2 h", caption: "Ronda sin alcohol para el manejo.", video: false },
  { id: "st-daniela", who: "daniela", barId: "marea-alta", productId: "p-mojito", ago: "hace 3 h", caption: "Mesa lista para el viernes.", video: true },
];

/** Presencia inicial de personas ficticias que comparten voluntariamente su ubicación. */
export const SEED_PRESENCE: Record<string, { barId: string; status: string }> = {
  sofia: { barId: "tintero", status: "Con ganas de brindar sin prisa" },
  carlos: { barId: "salitre", status: "Probando la IPA nueva" },
  andres: { barId: "casa-selva", status: "Abierto a conocer gente" },
  daniela: { barId: "casa-selva", status: "Esperando al grupo" },
  tomas: { barId: "casa-selva", status: "" },
  luciana: { barId: "casa-selva", status: "Vinilos esta noche" },
  diego: { barId: "casa-selva", status: "Modo cervecero" },
  camila: { barId: "tintero", status: "Poniendo música" },
  esteban: { barId: "tintero", status: "Trivia a las 9" },
};

/** Visitas iniciales (desbloqueos) por persona. Valeria: 8 de 25. */
export const SEED_VISITED: Record<string, string[]> = {
  valeria: ["casa-selva", "marea-alta", "tintero", "ceiba", "faro-azul", "patio-central", "luna-llena", "salitre"],
  mateo: ["ola-dorada", "rancho-alto", "sala-norte", "tierra-seca", "casa-selva", "club-cero"],
  sofia: ["tintero", "casa-selva", "marea-alta", "luna-llena", "brisa-roja", "isla-perla", "palo-santo", "bahia-club", "ceiba", "hoja-verde"],
  carlos: ["salitre", "pez-vela", "sabana", "calle-real", "casa-selva", "patio-central", "tierra-seca", "ola-dorada", "marea-alta", "luz-coco", "muelle-9", "faro-azul"],
  maria: ["isla-perla", "brisa-roja", "bahia-club", "palo-santo", "ceiba", "surf-sol", "hoja-verde", "casa-selva", "tintero", "marea-alta", "luna-llena", "faro-azul", "luz-coco", "club-cero"],
  andres: ["casa-selva", "marea-alta", "salitre", "calle-real", "patio-central", "sabana"],
  daniela: ["marea-alta", "casa-selva", "luna-llena", "tintero", "ceiba"],
  tomas: ["casa-selva"],
  luciana: ["surf-sol", "ceiba", "hoja-verde", "casa-selva", "isla-perla"],
  diego: ["salitre", "pez-vela", "sabana", "casa-selva", "calle-real", "tierra-seca", "patio-central"],
  camila: ["club-cero", "bahia-club", "tintero", "casa-selva", "sala-norte", "ola-dorada"],
  esteban: ["tintero", "casa-selva", "marea-alta"],
};
export const SEED_XP: Record<string, { week: number; month: number; all: number }> = {
  valeria: { week: 340, month: 780, all: 1560 }, mateo: { week: 410, month: 920, all: 1380 }, sofia: { week: 520, month: 1180, all: 2840 }, carlos: { week: 460, month: 1320, all: 3520 },
  maria: { week: 610, month: 1540, all: 4620 }, andres: { week: 220, month: 600, all: 1190 }, daniela: { week: 280, month: 650, all: 1010 }, tomas: { week: 40, month: 70, all: 70 },
  luciana: { week: 180, month: 430, all: 960 }, diego: { week: 300, month: 840, all: 2240 }, camila: { week: 380, month: 880, all: 1710 }, esteban: { week: 120, month: 310, all: 520 },
};
export const SEED_FRIENDS: Record<string, string[]> = {
  valeria: ["sofia", "carlos", "maria", "andres", "mateo", "daniela"],
  mateo: ["valeria", "camila", "diego", "esteban"],
  sofia: ["valeria", "maria", "daniela", "camila", "luciana"],
  carlos: ["valeria", "diego", "andres", "esteban", "mateo"],
  maria: ["valeria", "sofia", "luciana"], andres: ["valeria", "carlos", "daniela"], daniela: ["valeria", "sofia", "andres", "maria"],
  tomas: [], luciana: ["sofia", "maria"], diego: ["carlos", "mateo"], camila: ["mateo", "sofia"], esteban: ["carlos", "mateo"],
};

export type BarEvent = { id: string; barId: string; title: string; when: string; desc: string };
const EVENT_KINDS: Record<Category, [string, string][]> = {
  Cócteles: [["Noche de coctelería de autor", "Cuatro preparaciones nuevas con el equipo de barra."], ["Taller de aromáticos", "Aprendé a combinar hierbas y cítricos."]],
  Cervecería: [["Cata de cervezas locales", "Seis estilos guiados, con tablas para compartir."], ["Trivia cervecera", "Equipos de cuatro. Premios de la casa."]],
  Rooftop: [["Atardecer con DJ", "Set de apertura al caer el sol."], ["Noche de vinilos", "Selección de discos de la casa."]],
  Playa: [["Fogata y guitarras", "Música tranquila frente al mar."], ["Atardecer de verano", "Mesas bajas y menú de mariscos."]],
  "Música en vivo": [["Banda invitada", "Tres bandas locales en escenario."], ["Micrófono abierto", "Subí a cantar o tocar."]],
  Club: [["Noche de residentes", "DJ residentes hasta la madrugada."], ["Fiesta temática", "Código de vestimenta: todo en tonos oscuros."]],
};
const DATES = ["2026-12-04T20:00", "2026-12-11T19:30", "2026-12-12T21:00", "2026-12-18T20:00"];
export const EVENTS: BarEvent[] = BARS.flatMap((b) => EVENT_KINDS[b.cat].map(([title, desc], i) => ({ id: `${b.id}-e${i + 1}`, barId: b.id, title, desc, when: DATES[(b.id.length + i * 2) % DATES.length] })));
