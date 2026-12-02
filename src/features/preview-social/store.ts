/**
 * Estado y reglas de la maqueta ONZA Social. Todo es puro y vive en el navegador:
 * ninguna acción llama a Supabase, a pagos ni a los sistemas de pedidos o fidelización reales.
 * Las reglas de negocio (precio, edad, disponibilidad, saldo) se revalidan aquí y no en la UI.
 */
import { ACHIEVEMENTS, BARS, PEOPLE, PACKS, PRODUCTS, SEED_AVATARS, SEED_FRIENDS, SEED_POSTS, SEED_PRESENCE, SEED_VISITED, SEED_XP, TOWN_STORIES, ZONES, bar, barMenu, person, product, soldOut, zoneBars, type Post, type Zone } from "./data"
import { DRINK_KINDS, MAX_QTY, dateStr, daysAgo, isDrinkKind, isFuture, kindOfProduct, nowStamp, validStamp, type DrinkKind, type DrinkLog, type DrinkShare, type ShareShow } from "./drinks";
import { isUsable, itemKey, part, DEFAULT_AVATAR, type AvatarConfig, type Slot } from "./avatar-parts"

export type Period = "week" | "month" | "all";
export type LedgerKind = "cashback" | "coins" | "xp";
export type Ledger = { id: string; user: string; kind: LedgerKind; delta: number; label: string; barId?: string; ago: string };
export type CartLine = { productId: string; qty: number };
export type UserState = {
  avatar: AvatarConfig; owned: string[]; coins: number; xp: Record<Period, number>; cashback: Record<string, number>;
  visited: string[]; visits: Record<string, number>; favorites: string[]; friends: string[]; blocked: string[];
  checkIn: { barId: string } | null; visible: boolean; autoEnd: "3h" | "close" | "off"; status: string;
  achievements: string[]; purchaseXp: number; endedPresence: boolean; shareCounter: boolean; cart: { barId: string; lines: CartLine[] } | null;
};
export type GiftStatus = "pending" | "accepted" | "declined" | "delivered";
export type Gift = { id: string; from: string; to: string; barId: string; productId: string; message: string; status: GiftStatus; code: string; price: number; ago: string };
export type RsvpStatus = "invited" | "going" | "maybe" | "declined";
export type Plan = { id: string; title: string; host: string; barOptions: string[]; when: string; note: string; invited: Record<string, RsvpStatus>; votes: Record<string, string> };
export type NotifKind = "friend-arrived" | "gift" | "unlock" | "levelup" | "coins" | "plan" | "rank" | "friend-request" | "delivered" | "achievement";
export type Notif = { id: string; to: string; kind: NotifKind; title: string; body: string; ref?: string; barId?: string; ago: string; read: boolean };
export type Story = { id: string; who: string; barId: string; productId: string; caption: string; video: boolean; ago: string; shareId?: string };
export type Comment = { id: string; who: string; text: string };
export type FriendRequest = { id: string; from: string; to: string; status: "pending" | "accepted" | "declined" };
export type Order = { id: string; user: string; barId: string; total: number; paid: number; discount: number; ago: string; status: "paid" | "refunded" | "failed"; lines: CartLine[]; reward: number; coins: number };

export type State = {
  v: 1; me: string; seq: number; users: Record<string, UserState>; gifts: Gift[]; plans: Plan[]; notifs: Notif[]; stories: Story[]; posts: Post[];
  likes: Record<string, string[]>; comments: Record<string, Comment[]>; reactions: Record<string, Record<string, string>>;
  requests: FriendRequest[]; ledger: Ledger[]; orders: Order[]; eventGoing: Record<string, string[]>;
  drinks: DrinkLog[]; shares: DrinkShare[];
};

// ---------------------------------------------------------------------------
// XP, niveles y etapas del avatar
// ---------------------------------------------------------------------------
export const xpAt = (level: number) => 50 * (level - 1) * level;
export function levelOf(xp: number) {
  let l = 1;
  while (xpAt(l + 1) <= xp) l++;
  return l;
}
export const STAGES = [
  { level: 1, name: "Inicial", blurb: "Recién llegás. Tu personaje todavía no tiene marcas." },
  { level: 3, name: "Básico", blurb: "Un primer aro de luz: ya sos parte del círculo." },
  { level: 6, name: "Social activo", blurb: "Destellos a tu alrededor: tus amigos te reconocen." },
  { level: 10, name: "Avanzado", blurb: "Doble halo y estrellas: conocés la zona." },
  { level: 15, name: "Legendario", blurb: "Aura dorada. Reservada para quien explora y comparte." },
] as const;
export const stageOf = (level: number) => STAGES.reduce((acc, s, i) => (level >= s.level ? i : acc), 0);
export const EARN = { checkIn: 15, unlock: 120, order: 20, gift: 25, receive: 10, plan: 30, story: 15, delivered: 5 } as const;
export const PURCHASE_XP_CAP = 3; // XP por compra con tope: no se premia el volumen de consumo
export const MAX_REDEEM_PCT = 30; // regla de ejemplo del local: tope de canje de cashback por pedido

// ---------------------------------------------------------------------------
// Estado inicial
// ---------------------------------------------------------------------------
const WALLET: Record<string, { coins: number; owned: string[]; cashback: Record<string, number> }> = {
  valeria: { coins: 420, owned: ["glasses:shades", "hat:bandana"], cashback: { "casa-selva": 1200, tintero: 850, "patio-central": 300 } },
  mateo: { coins: 260, owned: [], cashback: { "ola-dorada": 640, "sala-norte": 200 } },
  sofia: { coins: 880, owned: ["hat:fedora", "frame:ring", "accessory:pearls"], cashback: { tintero: 1500 } },
  carlos: { coins: 640, owned: ["top:jacket"], cashback: { salitre: 900, "calle-real": 450 } },
};
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

function seedUser(id: string): UserState {
  const w = WALLET[id] ?? { coins: 100 + (hash(id) % 200), owned: [], cashback: {} };
  const visited = SEED_VISITED[id] ?? [];
  return {
    avatar: SEED_AVATARS[id] ?? DEFAULT_AVATAR[person(id).base], owned: w.owned, coins: w.coins, xp: { ...SEED_XP[id] }, cashback: w.cashback,
    visited, visits: Object.fromEntries(visited.map((b) => [b, 1 + (hash(id + b) % 9)])), favorites: id === "valeria" ? ["casa-selva", "tintero"] : [],
    friends: [], blocked: [], checkIn: null, visible: true, autoEnd: "3h", status: SEED_PRESENCE[id]?.status ?? "", achievements: [], purchaseXp: 0, endedPresence: false, shareCounter: ["valeria", "sofia", "carlos", "andres", "maria", "daniela"].includes(id), cart: null,
  };
}

const n = (to: string, kind: NotifKind, title: string, body: string, ago: string, ref?: string, barId?: string, read = false, i = 0): Notif => ({ id: `n-${to}-${kind}-${i}`, to, kind, title, body, ago, ref, barId, read });
/** Registros de ejemplo, relativos a la fecha actual (hoy, ayer…). */
function seedDrinks(s: State) {
  // Hoy: si la hora de ejemplo todavía no llegó, se comprime proporcionalmente dentro de lo que va del día (nunca en el futuro y sin cambiar el orden).
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const at = (days: number, hm: string) => {
    if (days > 0) return `${daysAgo(days)}T${hm}`;
    const [h, m] = hm.split(":").map(Number);
    const want = h * 60 + m;
    const min = want < nowMin ? want : Math.floor((want * nowMin) / (24 * 60));
    return `${daysAgo(0)}T${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
  };
  const order = (user: string, barId: string, days: number, hm: string, lines: CartLine[]) => {
    const id = nid(s, "o");
    const total = lines.reduce((a, l) => a + (product(l.productId)?.price ?? 0) * l.qty, 0);
    s.orders.push({ id, user, barId, total, paid: total, discount: 0, ago: days ? `hace ${days} d` : "hoy", status: "paid", lines, reward: Math.floor((total * bar(barId).cashbackPct) / 100), coins: Math.floor(total / 250) });
    for (const l of lines) { const p = product(l.productId)!; const kind = kindOfProduct(p); if (kind) s.drinks.push({ id: nid(s, "d"), user, source: "order", kind, name: p.name, qty: l.qty, barId, at: at(days, hm), orderId: id, productId: p.id, companions: [], photo: p.img, status: "active" }); }
  };
  const manual = (user: string, kind: DrinkKind, name: string, qty: number, days: number, hm: string, barId?: string, extra: Partial<DrinkLog> = {}) =>
    s.drinks.push({ id: nid(s, "d"), user, source: "manual", kind, name, qty, barId, at: at(days, hm), companions: [], status: "active", ...extra });
  // Valeria: 3 por pedido ONZA y 2 agregados por ella esta noche
  order("valeria", "casa-selva", 0, "20:10", [{ productId: "p-lager", qty: 2 }, { productId: "p-gt2", qty: 1 }]);
  manual("valeria", "shot", "Shot de tequila", 1, 0, "21:05", "casa-selva", { note: "Lo invitó un amigo en la barra", companions: ["sofia"] });
  manual("valeria", "beer", "Cerveza", 1, 0, "21:40", undefined, { note: "En efectivo, en la calle" });
  manual("valeria", "cocktail", "Mojito", 2, 2, "19:30", "marea-alta", { photo: "highball" });
  order("valeria", "salitre", 5, "18:45", [{ productId: "p-ipa", qty: 3 }]);
  manual("valeria", "zero", "Limonada", 2, 9, "17:00", "ceiba");
  manual("valeria", "wine", "Copa de vino", 1, 40, "20:00", undefined, { note: "Antes de usar ONZA" });
  // amigos
  order("carlos", "salitre", 0, "19:50", [{ productId: "p-ipa", qty: 2 }]);
  manual("carlos", "cocktail", "Gin tonic", 1, 0, "20:35", "salitre", { photo: "highball" });
  manual("sofia", "cocktail", "Spritz", 1, 0, "19:20", "tintero", { photo: "cocktail" });
  manual("sofia", "zero", "Kombucha", 1, 0, "20:10", "tintero");
  order("andres", "casa-selva", 0, "20:00", [{ productId: "p-virgin", qty: 1 }]);
  manual("mateo", "beer", "Cerveza", 2, 1, "21:00", "ola-dorada");
  const show = { count: true, drink: true, place: true, photo: true, people: true, avatar: true };
  s.shares.push({ id: "sh-carlos", user: "carlos", date: dateStr(), as: "feed", show, people: ["andres"], photo: "highball", barId: "salitre" });
}

export function initState(): State {
  const users = Object.fromEntries(PEOPLE.map((p) => [p.id, seedUser(p.id)]));
  // amistades simétricas
  for (const [a, list] of Object.entries(SEED_FRIENDS)) for (const b of list) {
    if (!users[a].friends.includes(b)) users[a].friends.push(b);
    if (!users[b].friends.includes(a)) users[b].friends.push(a);
  }
  for (const [id, p] of Object.entries(SEED_PRESENCE)) users[id].checkIn = { barId: p.barId };
  const s: State = {
    v: 1, me: "valeria", seq: 100, users, gifts: [], plans: [], notifs: [], stories: [], posts: SEED_POSTS, likes: { po3: ["sofia", "carlos"], po2: ["andres"] }, comments: { po3: [{ id: "cm1", who: "sofia", text: "¡Vamos por ese nivel 10!" }] },
    reactions: {}, requests: [{ id: "fr-seed", from: "luciana", to: "valeria", status: "pending" }], ledger: [], orders: [], eventGoing: { "casa-selva-e1": ["sofia", "andres"] }, drinks: [], shares: [],
  };
  s.gifts.push({ id: "g-seed", from: "andres", to: "valeria", barId: "casa-selva", productId: "p-spritz", message: "Para que arranques bien el viernes.", status: "pending", code: "ONZ-7K2Q", price: 4200, ago: "hace 2 h" });
  s.plans.push({
    id: "plan-seed", title: "Viernes en Tamarindo", host: "daniela", barOptions: ["marea-alta", "casa-selva", "luna-llena"], when: "2026-12-04T20:00", note: "Primera ronda a las 8. Tomamos algo y vemos adónde seguimos.",
    invited: { daniela: "going", sofia: "going", andres: "going", carlos: "going", maria: "maybe", valeria: "invited" }, votes: { sofia: "casa-selva", andres: "marea-alta", carlos: "casa-selva" },
  });
  s.stories = TOWN_STORIES.map((t) => ({ ...t }));
  seedDrinks(s);
  s.ledger = [
    { id: "l1", user: "valeria", kind: "xp", delta: 120, label: "Desbloqueaste Salitre Taproom", barId: "salitre", ago: "hace 3 días" },
    { id: "l2", user: "valeria", kind: "cashback", delta: 210, label: "Pedido en Casa Selva · 5%", barId: "casa-selva", ago: "hace 3 días" },
    { id: "l3", user: "valeria", kind: "coins", delta: 15, label: "Compra elegible en Casa Selva", barId: "casa-selva", ago: "hace 3 días" },
    { id: "l4", user: "valeria", kind: "cashback", delta: -300, label: "Canje en Tintero Rooftop", barId: "tintero", ago: "hace 5 días" },
    { id: "l5", user: "valeria", kind: "coins", delta: 50, label: "Logro: Explorador", ago: "hace 6 días" },
    { id: "l6", user: "valeria", kind: "xp", delta: 40, label: "Check-in en Marea Alta", barId: "marea-alta", ago: "hace 6 días" },
  ];
  s.notifs = [
    n("valeria", "gift", "Recibiste un trago", "Andrés te envió un Spritz de guayaba en Casa Selva.", "hace 2 h", "g-seed", "casa-selva", false, 1),
    n("valeria", "friend-arrived", "Sofía llegó a un bar", "Está en Tintero Rooftop. ¿Te sumás?", "hace 12 min", "sofia", "tintero", false, 2),
    n("valeria", "plan", "Te invitaron a salir", "Daniela organiza «Viernes en Tamarindo». 4 confirmados.", "hace 3 h", "plan-seed", undefined, false, 3),
    n("valeria", "rank", "Nueva posición en el ranking", "Subiste al puesto 5 entre tus amigos esta semana.", "ayer", "rankings", undefined, true, 4),
    n("valeria", "levelup", "¡Subiste de nivel!", "Llegaste al nivel 6: tu avatar evolucionó a «Social activo».", "hace 2 días", "evolution", undefined, true, 5),
    n("valeria", "coins", "Ganaste Avatar Coins", "+50 monedas por el logro «Explorador».", "hace 6 días", "wallet", undefined, true, 6),
    n("valeria", "unlock", "Desbloqueaste un establecimiento", "Salitre Taproom ya está en tu mapa.", "hace 3 días", "salitre", "salitre", true, 7),
    n("valeria", "friend-request", "Solicitud de amistad", "Luciana quiere ser tu amiga.", "hace 1 h", "fr-seed", undefined, false, 8),
    n("mateo", "friend-arrived", "Camila llegó a un bar", "Está en Tintero Rooftop.", "hace 20 min", "camila", "tintero", false, 1),
    n("sofia", "plan", "Te invitaron a salir", "Daniela organiza «Viernes en Tamarindo».", "hace 3 h", "plan-seed", undefined, false, 1),
    n("carlos", "unlock", "Desbloqueaste un establecimiento", "Salitre Taproom ya está en tu mapa.", "hace 40 min", "salitre", "salitre", false, 1),
  ];
  for (const id of Object.keys(users)) settleAchievements(s, id, true);
  return s;
}

// ---------------------------------------------------------------------------
// Selectores y reglas de lectura
// ---------------------------------------------------------------------------
export const levelFor = (u: UserState) => levelOf(u.xp.all);
export const progressIn = (visited: readonly string[], zone: Zone) => ({ done: zoneBars(zone).filter((b) => visited.includes(b.id)).length, total: zoneBars(zone).length });
export const zonesCompleted = (visited: readonly string[]) => ZONES.filter((z) => { const p = progressIn(visited, z); return p.done === p.total; });
export const cashbackTotal = (u: UserState) => Object.values(u.cashback).reduce((a, b) => a + b, 0);
export const unread = (s: State, uid = s.me) => s.notifs.filter((x) => x.to === uid && !x.read).length;
export const presentAt = (s: State, barId: string) => PEOPLE.filter((p) => s.users[p.id].checkIn?.barId === barId && s.users[p.id].visible);
export const mutualFriends = (s: State, a: string, b: string) => s.users[a].friends.filter((f) => s.users[b].friends.includes(f));
export const cartTotal = (u: UserState) => (u.cart ? u.cart.lines.reduce((a, l) => a + (product(l.productId)?.price ?? 0) * l.qty, 0) : 0);
export const maxRedeem = (u: UserState) => (u.cart ? Math.min(u.cashback[u.cart.barId] ?? 0, Math.floor((cartTotal(u) * MAX_REDEEM_PCT) / 100)) : 0);
export const planGoing = (p: Plan) => Object.values(p.invited).filter((v) => v === "going").length;
export function planLeader(p: Plan) {
  const t: Record<string, number> = {};
  for (const v of Object.values(p.votes)) t[v] = (t[v] ?? 0) + 1;
  return p.barOptions.slice().sort((a, b) => (t[b] ?? 0) - (t[a] ?? 0))[0];
}
export function achievementsFor(s: State, uid: string): string[] {
  const u = s.users[uid];
  const out: string[] = [];
  if (u.visited.length >= 1) out.push("first-checkin");
  if (u.visited.length >= 5) out.push("explorer-5");
  if (u.visited.length >= 12) out.push("explorer-12");
  if (s.gifts.some((g) => g.from === uid)) out.push("kind");
  if (zonesCompleted(u.visited).length) out.push("zone");
  if (u.friends.length >= 5) out.push("social");
  if (s.plans.some((p) => p.host === uid)) out.push("host");
  if (s.stories.some((x) => x.who === uid && x.id.startsWith("my-"))) out.push("story");
  if (u.endedPresence) out.push("responsible");
  if (levelFor(u) >= 5) out.push("level-5");
  return out;
}

export type RankRow = { id: string; value: number; sub?: number; sub2?: number };
export function friendRanking(s: State, period: Period, uid = s.me): RankRow[] {
  const ids = [uid, ...s.users[uid].friends];
  return ids.map((id) => ({ id, value: s.users[id].xp[period], sub: s.users[id].visited.length, sub2: achievementsFor(s, id).length })).sort((a, b) => b.value - a.value);
}
const FACTOR: Record<Period, number> = { week: 0.2, month: 0.55, all: 1 };
export function barRanking(s: State, barId: string, period: Period): RankRow[] {
  const rows: RankRow[] = [];
  for (const p of PEOPLE) {
    const u = s.users[p.id];
    if (!u.visited.includes(barId)) continue;
    const visits = u.visits[barId] ?? 1;
    const part = 20 + (hash(p.id + barId) % 60) + s.gifts.filter((g) => g.from === p.id && g.barId === barId).length * 15 + s.orders.filter((o) => o.user === p.id && o.barId === barId).length * 10;
    rows.push({ id: p.id, value: Math.round((visits * 10 + part) * FACTOR[period]), sub: visits });
  }
  return rows.sort((a, b) => b.value - a.value);
}
export function explorationRanking(s: State): RankRow[] {
  return PEOPLE.map((p) => ({ id: p.id, value: s.users[p.id].visited.length, sub: zonesCompleted(s.users[p.id].visited).length, sub2: achievementsFor(s, p.id).filter((a) => a.startsWith("explorer") || a === "zone").length })).sort((a, b) => b.value - a.value || (b.sub ?? 0) - (a.sub ?? 0));
}

export type GiftCheck = { ok: true } | { ok: false; reason: string };
/** Reglas de envío de un trago (se aplican en la UI para explicar y en el reducer para no confiar en ella). */
export function giftCheck(s: State, a: { to: string; barId: string; productId: string }, from = s.me): GiftCheck {
  const p = product(a.productId);
  const target = s.users[a.to];
  if (!p || !target || !bar(a.barId).menu.includes(a.productId)) return { ok: false, reason: "Esa bebida no está en el menú de este bar." };
  if (p.drink === false) return { ok: false, reason: "Solo se pueden enviar bebidas." };
  if (a.to === from) return { ok: false, reason: "No podés enviarte un trago a vos mismo." };
  if (target.blocked.includes(from) || s.users[from].blocked.includes(a.to)) return { ok: false, reason: "No podés enviar tragos a este usuario." };
  if (!target.visible || target.checkIn?.barId !== a.barId) return { ok: false, reason: "Esta persona ya no comparte su presencia en este bar." };
  if (soldOut(a.barId, a.productId)) return { ok: false, reason: "Producto agotado en este momento. Elegí otro." };
  if (p.alcohol && !person(from).ageVerified) return { ok: false, reason: "Tu mayoría de edad no está verificada." };
  if (p.alcohol && !person(a.to).ageVerified) return { ok: false, reason: "Esta persona no tiene la mayoría de edad verificada. Podés enviarle una bebida sin alcohol." };
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Acciones
// ---------------------------------------------------------------------------
export type Action =
  | { t: "switch"; id: string } | { t: "reset" }
  | { t: "checkIn"; barId: string } | { t: "endPresence" } | { t: "setVisible"; v: boolean } | { t: "setAutoEnd"; v: UserState["autoEnd"] } | { t: "setStatus"; v: string }
  | { t: "block"; id: string } | { t: "unblock"; id: string } | { t: "favorite"; barId: string }
  | { t: "friendRequest"; to: string } | { t: "respondRequest"; id: string; accept: boolean } | { t: "npcAccept"; id: string }
  | { t: "sendGift"; to: string; barId: string; productId: string; message: string }
  | { t: "respondGift"; id: string; accept: boolean } | { t: "deliverGift"; id: string }
  | { t: "addToCart"; barId: string; productId: string } | { t: "setQty"; productId: string; qty: number } | { t: "clearCart" } | { t: "placeOrder"; redeem: number; at?: string } | { t: "failOrder" } | { t: "cancelOrder"; orderId: string }
  | { t: "addDrink"; kind: DrinkKind; qty: number; at?: string; barId?: string; name?: string; note?: string; photo?: string; planId?: string; companions?: string[]; sameOrder?: boolean }
  | { t: "editDrink"; id: string; patch: Partial<Pick<DrinkLog, "kind" | "qty" | "at" | "barId" | "name" | "note" | "photo" | "planId" | "companions">> } | { t: "deleteDrink"; id: string } | { t: "excludeLog"; id: string }
  | { t: "setShareCounter"; v: boolean } | { t: "shareNight"; as: DrinkShare["as"]; date?: string; show: ShareShow; people: string[]; photo?: string; barId?: string }
  | { t: "buyItem"; slot: Slot; id: string } | { t: "setPart"; slot: Slot; id: string } | { t: "setBase"; base: "m" | "f" } | { t: "resetAvatar" }
  | { t: "buyCoins"; packId: string }
  | { t: "like"; postId: string } | { t: "comment"; postId: string; text: string } | { t: "react"; storyId: string; emoji: string } | { t: "addStory"; barId: string; productId: string; caption: string }
  | { t: "createPlan"; title: string; barOptions: string[]; when: string; note: string; invited: string[] }
  | { t: "rsvp"; planId: string; status: RsvpStatus } | { t: "vote"; planId: string; barId: string }
  | { t: "eventGoing"; eventId: string }
  | { t: "read"; id: string } | { t: "readAll" };

const nid = (s: State, p: string) => `${p}${s.seq++}`;
function notify(s: State, to: string, kind: NotifKind, title: string, body: string, ref?: string, barId?: string) {
  s.notifs.unshift({ id: nid(s, "n"), to, kind, title, body, ago: "ahora", read: false, ref, barId });
}
function ledger(s: State, user: string, kind: LedgerKind, delta: number, label: string, barId?: string) {
  if (delta) s.ledger.unshift({ id: nid(s, "lg-"), user, kind, delta, label, barId, ago: "ahora" });
}
function addCoins(s: State, uid: string, v: number, label: string, barId?: string) {
  s.users[uid].coins += v;
  ledger(s, uid, "coins", v, label, barId);
}
function settleAchievements(s: State, uid: string, silent = false) {
  const u = s.users[uid];
  for (const id of achievementsFor(s, uid)) {
    if (u.achievements.includes(id)) continue;
    u.achievements.push(id);
    if (silent) continue;
    const a = ACHIEVEMENTS.find((x) => x.id === id)!;
    addCoins(s, uid, 25, `Logro: ${a.name}`);
    notify(s, uid, "achievement", `Logro desbloqueado: ${a.name}`, `${a.desc} +25 Avatar Coins.`, "achievements");
  }
}
function addXp(s: State, uid: string, v: number, label: string, barId?: string) {
  const u = s.users[uid];
  const before = friendRanking(s, "week", uid).findIndex((r) => r.id === uid);
  const lvlBefore = levelFor(u);
  (["week", "month", "all"] as Period[]).forEach((p) => (u.xp[p] += v));
  ledger(s, uid, "xp", v, label, barId);
  const lvl = levelFor(u);
  if (lvl > lvlBefore) {
    addCoins(s, uid, 50 * (lvl - lvlBefore), `Bonus por nivel ${lvl}`);
    const stageUp = stageOf(lvl) > stageOf(lvlBefore);
    notify(s, uid, "levelup", "¡Subiste de nivel!", stageUp ? `Nivel ${lvl}: tu avatar evolucionó a «${STAGES[stageOf(lvl)].name}».` : `Llegaste al nivel ${lvl}. +${50 * (lvl - lvlBefore)} Avatar Coins.`, "evolution");
    s.posts = [{ id: nid(s, "po"), kind: "levelup", who: uid, ago: "ahora", text: `subió al nivel ${lvl}`, level: lvl }, ...s.posts];
  }
  const after = friendRanking(s, "week", uid).findIndex((r) => r.id === uid);
  if (after < before) notify(s, uid, "rank", "Nueva posición en el ranking", `Subiste al puesto ${after + 1} entre tus amigos esta semana.`, "rankings");
}
function purchaseXp(s: State, uid: string, v: number, label: string, barId?: string) {
  const u = s.users[uid];
  if (u.purchaseXp >= PURCHASE_XP_CAP) return;
  u.purchaseXp++;
  addXp(s, uid, v, label, barId);
}
function buildManual(s: State, uid: string, a: { kind: DrinkKind; qty: number; at: string; barId?: string; name?: string; note?: string; photo?: string; planId?: string; companions?: string[] }, id: string): DrinkLog {
  const u = s.users[uid];
  const planOk = a.planId && s.plans.some((p) => p.id === a.planId && uid in p.invited);
  return {
    id, user: uid, source: "manual", kind: a.kind, name: (a.name ?? "").trim().slice(0, 40) || DRINK_KINDS.find((k) => k.id === a.kind)!.label, qty: a.qty,
    barId: a.barId && BARS.some((b) => b.id === a.barId) ? a.barId : undefined, at: a.at, planId: planOk ? a.planId : undefined,
    companions: (a.companions ?? []).filter((c) => u.friends.includes(c)).slice(0, 5), photo: a.photo && PRODUCTS.some((p) => p.img === a.photo) ? a.photo : undefined,
    note: a.note?.trim().slice(0, 80) || undefined, status: "active",
  };
}
const code = (s: State) => `ONZ-${(((s.seq * 2654435761) >>> 0).toString(36) + "XXXX").slice(0, 4).toUpperCase()}`;

export function reduce(prev: State, a: Action): State {
  if (a.t === "reset") return initState();
  const s = structuredClone(prev);
  const me = s.me;
  const u = s.users[me];
  switch (a.t) {
    case "switch":
      if (s.users[a.id]) s.me = a.id;
      return s;
    case "checkIn": {
      if (u.checkIn?.barId === a.barId) return prev;
      const b = bar(a.barId);
      u.checkIn = { barId: a.barId };
      u.endedPresence = false;
      u.visits[a.barId] = (u.visits[a.barId] ?? 0) + 1;
      if (!u.visited.includes(a.barId)) {
        u.visited.push(a.barId);
        addXp(s, me, EARN.unlock, `Desbloqueaste ${b.name}`, a.barId);
        addCoins(s, me, 30, `Bar nuevo: ${b.name}`, a.barId);
        notify(s, me, "unlock", "Desbloqueaste un establecimiento", `${b.name} ya está en tu mapa. +120 XP y +30 Avatar Coins.`, a.barId, a.barId);
        s.posts = [{ id: nid(s, "po"), kind: "unlock", who: me, barId: a.barId, ago: "ahora", text: `desbloqueó un nuevo bar: ${b.name}` }, ...s.posts];
      } else addXp(s, me, EARN.checkIn, `Check-in en ${b.name}`, a.barId);
      if (u.visible) for (const f of u.friends) notify(s, f, "friend-arrived", `${person(me).name.split(" ")[0]} llegó a un bar`, `Está en ${b.name}. ¿Te sumás?`, me, a.barId);
      settleAchievements(s, me);
      return s;
    }
    case "endPresence":
      u.checkIn = null;
      u.endedPresence = true;
      settleAchievements(s, me);
      return s;
    case "setVisible": u.visible = a.v; return s;
    case "setAutoEnd": u.autoEnd = a.v; return s;
    case "setStatus": u.status = a.v.slice(0, 60); return s;
    case "block":
      if (a.id === me) return prev;
      if (!u.blocked.includes(a.id)) u.blocked.push(a.id);
      u.friends = u.friends.filter((f) => f !== a.id);
      s.users[a.id].friends = s.users[a.id].friends.filter((f) => f !== me);
      s.requests = s.requests.filter((r) => !(r.status === "pending" && [r.from, r.to].includes(a.id) && [r.from, r.to].includes(me)));
      return s;
    case "unblock": u.blocked = u.blocked.filter((x) => x !== a.id); return s;
    case "favorite": u.favorites = u.favorites.includes(a.barId) ? u.favorites.filter((x) => x !== a.barId) : [...u.favorites, a.barId]; return s;
    case "friendRequest": {
      if (a.to === me || u.friends.includes(a.to) || s.users[a.to].blocked.includes(me) || u.blocked.includes(a.to) || s.requests.some((r) => r.status === "pending" && r.from === me && r.to === a.to)) return prev;
      const id = nid(s, "fr");
      s.requests.push({ id, from: me, to: a.to, status: "pending" });
      notify(s, a.to, "friend-request", "Solicitud de amistad", `${person(me).name} quiere ser tu amigo.`, id);
      return s;
    }
    case "respondRequest": {
      const r = s.requests.find((x) => x.id === a.id);
      if (!r || r.status !== "pending" || r.to !== me) return prev;
      r.status = a.accept ? "accepted" : "declined";
      if (a.accept) {
        u.friends.push(r.from);
        s.users[r.from].friends.push(me);
        notify(s, r.from, "friend-request", "Solicitud aceptada", `${person(me).name} aceptó tu solicitud.`, me);
        settleAchievements(s, me);
        settleAchievements(s, r.from);
      }
      return s;
    }
    case "npcAccept": {
      // Simulación: la otra persona (ficticia) acepta la solicitud que enviaste.
      const r = s.requests.find((x) => x.id === a.id);
      if (!r || r.status !== "pending" || r.from !== me || s.users[r.to].blocked.includes(me)) return prev;
      r.status = "accepted";
      u.friends.push(r.to);
      s.users[r.to].friends.push(me);
      notify(s, me, "friend-request", "Solicitud aceptada", `${person(r.to).name} aceptó tu solicitud.`, r.to);
      settleAchievements(s, me);
      return s;
    }
    case "sendGift": {
      if (!giftCheck(s, a).ok) return prev;
      const p = product(a.productId)!;
      const g: Gift = { id: nid(s, "g"), from: me, to: a.to, barId: a.barId, productId: a.productId, message: a.message.trim().slice(0, 100), status: "pending", code: code(s), price: p.price, ago: "ahora" };
      s.gifts.unshift(g);
      notify(s, a.to, "gift", "Recibiste un trago", `${person(me).name.split(" ")[0]} te envió ${p.name} en ${bar(a.barId).name}.`, g.id, a.barId);
      addCoins(s, me, Math.floor(p.price / 250), `Compra elegible: regalo en ${bar(a.barId).name}`, a.barId);
      purchaseXp(s, me, EARN.gift, "Enviaste un trago", a.barId);
      settleAchievements(s, me);
      return s;
    }
    case "respondGift": {
      const g = s.gifts.find((x) => x.id === a.id);
      if (!g || g.status !== "pending" || g.to !== me) return prev;
      g.status = a.accept ? "accepted" : "declined";
      const name = person(me).name.split(" ")[0];
      if (a.accept) {
        addXp(s, me, EARN.receive, "Aceptaste un trago");
        notify(s, g.from, "gift", "Aceptaron tu trago", `${name} aceptó tu regalo.`, g.id, g.barId);
      } else notify(s, g.from, "gift", "Rechazaron tu trago", `${name} no lo aceptó. Reembolso simulado de ₡${g.price.toLocaleString("es-CR")}.`, g.id, g.barId);
      return s;
    }
    case "deliverGift": {
      const g = s.gifts.find((x) => x.id === a.id);
      if (!g || g.status !== "accepted" || g.to !== me || u.checkIn?.barId !== g.barId) return prev;
      g.status = "delivered";
      addXp(s, me, EARN.delivered, "Retiraste un trago", g.barId);
      notify(s, g.from, "delivered", "Tu trago fue entregado", `${person(me).name.split(" ")[0]} retiró ${product(g.productId)?.name} en ${bar(g.barId).name}.`, g.id, g.barId);
      return s;
    }
    case "addToCart": {
      if (!bar(a.barId).menu.includes(a.productId) || soldOut(a.barId, a.productId)) return prev;
      if (!u.cart || u.cart.barId !== a.barId) u.cart = { barId: a.barId, lines: [] };
      const line = u.cart.lines.find((l) => l.productId === a.productId);
      if (line) line.qty = Math.min(6, line.qty + 1);
      else u.cart.lines.push({ productId: a.productId, qty: 1 });
      return s;
    }
    case "setQty": {
      if (!u.cart) return prev;
      u.cart.lines = u.cart.lines.map((l) => (l.productId === a.productId ? { ...l, qty: Math.max(0, Math.min(6, a.qty)) } : l)).filter((l) => l.qty > 0);
      if (!u.cart.lines.length) u.cart = null;
      return s;
    }
    case "clearCart": u.cart = null; return s;
    case "placeOrder": {
      if (!u.cart) return prev;
      const total = cartTotal(u);
      const redeem = Math.max(0, Math.min(Math.floor(a.redeem), maxRedeem(u)));
      const b = bar(u.cart.barId);
      const paid = total - redeem;
      const reward = Math.floor((paid * b.cashbackPct) / 100);
      u.cashback[b.id] = (u.cashback[b.id] ?? 0) - redeem + reward;
      ledger(s, me, "cashback", -redeem, `Canje en ${b.name}`, b.id);
      ledger(s, me, "cashback", reward, `Pedido en ${b.name} · ${b.cashbackPct}%`, b.id);
      addCoins(s, me, Math.floor(paid / 250), `Compra elegible en ${b.name}`, b.id);
      const orderId = nid(s, "o");
      const lines = u.cart.lines.map((l) => ({ ...l }));
      s.orders.unshift({ id: orderId, user: me, barId: b.id, total, paid, discount: redeem, ago: "ahora", status: "paid", lines, reward, coins: Math.floor(paid / 250) });
      // Contador automático: solo bebidas del pedido (la comida no cuenta), con origen «Pedido ONZA».
      const stamp = a.at && validStamp(a.at) ? a.at : nowStamp();
      for (const l of lines) {
        const p = product(l.productId);
        const kind = p ? kindOfProduct(p) : null;
        if (p && kind) s.drinks.unshift({ id: nid(s, "d"), user: me, source: "order", kind, name: p.name, qty: l.qty, barId: b.id, at: stamp, orderId, productId: p.id, companions: [], photo: p.img, status: "active" });
      }
      purchaseXp(s, me, EARN.order, `Pedido en ${b.name}`, b.id);
      u.cart = null;
      return s;
    }
    case "failOrder": {
      // Pago fallido: no se registra nada ni se acredita nada; el pedido queda como intento fallido.
      if (!u.cart) return prev;
      s.orders.unshift({ id: nid(s, "o"), user: me, barId: u.cart.barId, total: cartTotal(u), paid: 0, discount: 0, ago: "ahora", status: "failed", lines: u.cart.lines.map((l) => ({ ...l })), reward: 0, coins: 0 });
      return s;
    }
    case "cancelOrder": {
      // Devolución idempotente: anula los registros del pedido (sin duplicar) y revierte cashback y monedas.
      const o = s.orders.find((x) => x.id === a.orderId);
      if (!o || o.user !== me || o.status !== "paid") return prev;
      o.status = "refunded";
      for (const l of s.drinks) if (l.orderId === o.id) l.status = "voided";
      u.cashback[o.barId] = Math.max(0, (u.cashback[o.barId] ?? 0) + o.discount - o.reward);
      ledger(s, me, "cashback", o.discount - o.reward, `Devolución de pedido en ${bar(o.barId).name}`, o.barId);
      const back = Math.min(u.coins, o.coins);
      u.coins -= back;
      ledger(s, me, "coins", -back, `Devolución de pedido en ${bar(o.barId).name}`, o.barId);
      return s;
    }
    case "addDrink": {
      // Registro manual: sin comprobante, sin transacción, sin cashback, monedas ni XP.
      const qty = Math.floor(a.qty);
      const at = a.at && validStamp(a.at) ? a.at : nowStamp();
      if (!isDrinkKind(a.kind) || !(qty >= 1 && qty <= MAX_QTY) || isFuture(at) || a.sameOrder) return prev;
      s.drinks.unshift(buildManual(s, me, { ...a, qty, at }, nid(s, "d")));
      return s;
    }
    case "editDrink": {
      const l = s.drinks.find((x) => x.id === a.id);
      if (!l || l.user !== me || l.source !== "manual") return prev;
      const qty = a.patch.qty === undefined ? l.qty : Math.floor(a.patch.qty);
      const at = a.patch.at ?? l.at;
      if (!(qty >= 1 && qty <= MAX_QTY) || !validStamp(at) || isFuture(at) || (a.patch.kind !== undefined && !isDrinkKind(a.patch.kind))) return prev;
      Object.assign(l, buildManual(s, me, { kind: a.patch.kind ?? l.kind, qty, at, barId: "barId" in a.patch ? a.patch.barId : l.barId, name: a.patch.name ?? l.name, note: "note" in a.patch ? a.patch.note : l.note, photo: "photo" in a.patch ? a.patch.photo : l.photo, planId: "planId" in a.patch ? a.patch.planId : l.planId, companions: a.patch.companions ?? l.companions }, l.id));
      return s;
    }
    case "deleteDrink": {
      const i = s.drinks.findIndex((x) => x.id === a.id && x.user === me && x.source === "manual");
      if (i < 0) return prev;
      s.drinks.splice(i, 1);
      return s;
    }
    case "excludeLog": {
      // «No lo tomé yo» (p. ej. se lo compró a un amigo): se oculta del contador sin tocar el pedido real.
      const l = s.drinks.find((x) => x.id === a.id && x.user === me && x.source === "order");
      if (!l) return prev;
      l.excluded = !l.excluded;
      return s;
    }
    case "setShareCounter": u.shareCounter = a.v; return s;
    case "shareNight": {
      const date = a.date && /^\d{4}-\d{2}-\d{2}$/.test(a.date) ? a.date : dateStr();
      const id = nid(s, "sh-");
      const people = a.people.filter((p) => u.friends.includes(p)).slice(0, 5);
      s.shares.unshift({ id, user: me, date, as: a.as, show: a.show, people, photo: a.photo, barId: a.barId && bar(a.barId) ? a.barId : undefined });
      if (a.as === "feed") s.posts = [{ id: nid(s, "po"), kind: "drinks", who: me, barId: a.barId, ago: "ahora", text: "", ref: id }, ...s.posts];
      if (a.as === "story") s.stories.unshift({ id: nid(s, "my-"), who: me, barId: a.barId ?? u.checkIn?.barId ?? u.visited[0] ?? "casa-selva", productId: product(a.photo ?? "")?.id ?? "p-spritz", caption: "", video: false, ago: "ahora", shareId: id });
      return s;
    }
    case "buyItem": {
      const p = part(a.slot, a.id);
      const key = itemKey(a.slot, a.id);
      if (!p?.price || u.owned.includes(key) || u.coins < p.price || levelFor(u) < (p.unlockLevel ?? 1)) return prev;
      u.coins -= p.price;
      u.owned.push(key);
      ledger(s, me, "coins", -p.price, `Compraste ${p.label}`);
      return s;
    }
    case "setPart":
      if (!part(a.slot, a.id) || !isUsable(a.slot, a.id, u.owned)) return prev;
      u.avatar[a.slot] = a.id;
      return s;
    case "setBase": u.avatar = { ...DEFAULT_AVATAR[a.base], skin: u.avatar.skin, hairColor: u.avatar.hairColor, eyeColor: u.avatar.eyeColor, topColor: u.avatar.topColor, build: u.avatar.build, base: a.base }; return s;
    case "resetAvatar": u.avatar = { ...DEFAULT_AVATAR[u.avatar.base] }; return s;
    case "buyCoins": {
      const pack = PACKS.find((x) => x.id === a.packId);
      if (!pack) return prev;
      addCoins(s, me, pack.coins + pack.bonus, `Paquete de ${pack.coins} monedas (pago simulado)`);
      notify(s, me, "coins", "Ganaste Avatar Coins", `+${(pack.coins + pack.bonus).toLocaleString("es-CR")} monedas acreditadas. Compra simulada, no se cobró nada.`, "wallet");
      return s;
    }
    case "like": {
      const l = s.likes[a.postId] ?? [];
      s.likes[a.postId] = l.includes(me) ? l.filter((x) => x !== me) : [...l, me];
      return s;
    }
    case "comment": {
      const text = a.text.trim().slice(0, 140);
      if (!text) return prev;
      s.comments[a.postId] = [...(s.comments[a.postId] ?? []), { id: nid(s, "cm"), who: me, text }];
      return s;
    }
    case "react": {
      const r = s.reactions[a.storyId] ?? {};
      if (r[me] === a.emoji) delete r[me];
      else r[me] = a.emoji;
      s.reactions[a.storyId] = r;
      return s;
    }
    case "addStory": {
      if (!bar(a.barId).menu.includes(a.productId)) return prev;
      s.stories.unshift({ id: nid(s, "my-"), who: me, barId: a.barId, productId: a.productId, caption: a.caption.trim().slice(0, 80), video: false, ago: "ahora" });
      addXp(s, me, EARN.story, "Publicaste una historia", a.barId);
      settleAchievements(s, me);
      return s;
    }
    case "createPlan": {
      const title = a.title.trim().slice(0, 50);
      if (!title || !a.barOptions.length || !a.invited.length) return prev;
      const invited: Record<string, RsvpStatus> = { [me]: "going" };
      for (const f of a.invited) if (u.friends.includes(f)) invited[f] = "invited";
      const id = nid(s, "plan-");
      s.plans.unshift({ id, title, host: me, barOptions: a.barOptions.slice(0, 4), when: a.when, note: a.note.slice(0, 120), invited, votes: {} });
      for (const f of Object.keys(invited)) if (f !== me) notify(s, f, "plan", "Te invitaron a salir", `${person(me).name.split(" ")[0]} organiza «${title}».`, id);
      s.posts = [{ id: nid(s, "po"), kind: "plan", who: me, barId: a.barOptions[0], ago: "ahora", text: `organiza «${title}»`, ref: id }, ...s.posts];
      addXp(s, me, EARN.plan, "Organizaste una salida");
      settleAchievements(s, me);
      return s;
    }
    case "rsvp": {
      const p = s.plans.find((x) => x.id === a.planId);
      if (!p || !(me in p.invited)) return prev;
      p.invited[me] = a.status;
      if (me !== p.host && a.status === "going") notify(s, p.host, "plan", "Confirmaron asistencia", `${person(me).name.split(" ")[0]} va a «${p.title}».`, p.id);
      return s;
    }
    case "vote": {
      const p = s.plans.find((x) => x.id === a.planId);
      if (!p || !(me in p.invited) || !p.barOptions.includes(a.barId)) return prev;
      p.votes[me] = a.barId;
      return s;
    }
    case "eventGoing": {
      const l = s.eventGoing[a.eventId] ?? [];
      s.eventGoing[a.eventId] = l.includes(me) ? l.filter((x) => x !== me) : [...l, me];
      return s;
    }
    case "read": {
      const x = s.notifs.find((m) => m.id === a.id && m.to === me);
      if (x) x.read = true;
      return s;
    }
    case "readAll": s.notifs.filter((m) => m.to === me).forEach((m) => (m.read = true)); return s;
  }
}

export const STORAGE_KEY = "onza-social-preview-v1";
export function loadState(raw: string | null): State {
  try {
    if (raw) {
      const p = JSON.parse(raw) as State;
      if (p?.v === 1 && p.users && p.users[p.me] && p.eventGoing && p.drinks && p.shares) return p;
    }
  } catch {
    /* estado corrupto: se descarta */
  }
  return initState();
}
export { BARS, barMenu };
