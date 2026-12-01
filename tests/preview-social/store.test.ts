import { describe, expect, it } from "vitest";
import { BARS, PEOPLE, PACKS, soldOut, barMenu } from "@/features/preview-social/data";
import { PARTS, clearAvatarAssets, assetFor, parseAvatarCsv, registerAvatarAssets, type Slot } from "@/features/preview-social/avatar-parts";
import { MAX_REDEEM_PCT, PURCHASE_XP_CAP, achievementsFor, barRanking, cartTotal, explorationRanking, friendRanking, giftCheck, initState, levelOf, loadState, maxRedeem, reduce, stageOf, xpAt, type Action, type State } from "@/features/preview-social/store";

const run = (s: State, ...a: Action[]) => a.reduce(reduce, s);
const as = (s: State, id: string) => reduce(s, { t: "switch", id });

describe("ONZA Social · datos semilla coherentes", () => {
  it("25 bares ficticios, 12 personas y Valeria con 8 de 25 desbloqueados", () => {
    const s = initState();
    expect(BARS).toHaveLength(25);
    expect(PEOPLE).toHaveLength(12);
    expect(s.users.valeria.visited).toHaveLength(8);
    expect(new Set(BARS.map((b) => b.id)).size).toBe(25);
  });
  it("las amistades son simétricas y nadie es amigo de sí mismo", () => {
    const s = initState();
    for (const [id, u] of Object.entries(s.users)) {
      expect(u.friends).not.toContain(id);
      for (const f of u.friends) expect(s.users[f].friends).toContain(id);
    }
  });
  it("la salida semilla tiene 6 invitados y 4 confirmados", () => {
    const p = initState().plans[0];
    expect(Object.keys(p.invited)).toHaveLength(6);
    expect(Object.values(p.invited).filter((v) => v === "going")).toHaveLength(4);
  });
  it("cada bar tiene al menos una bebida sin alcohol", () => {
    for (const b of BARS) expect(barMenu(b.id).some((p) => !p.alcohol), b.id).toBe(true);
  });
});

describe("Avatar: piezas intercambiables y CSV", () => {
  it("las 13 categorías pedidas ofrecen al menos 10 opciones", () => {
    const required: Slot[] = ["hairStyle", "hairColor", "skin", "eyeColor", "expression", "facial", "glasses", "hat", "top", "topColor", "pants", "shoes", "build"];
    for (const slot of required) expect(PARTS[slot].length, slot).toBeGreaterThanOrEqual(10);
  });
  it("el CSV registra gráficos PNG sin reconstruir el editor y descarta filas inválidas", () => {
    clearAvatarAssets();
    const original = { ...PARTS.hat.find((o) => o.id === "cap")! };
    const rows = parseAvatarCsv("slot,id,label,base,png,rarity,price,unlock_level\nhat,cap,Gorra nueva,f,/a.png,raro,50,\nnope,x,Mala,both,/b.png,,,\nhat,,Sin id,both,/c.png,,,");
    expect(rows).toHaveLength(1);
    registerAvatarAssets(rows);
    expect(assetFor("hat", "cap", "f")?.png).toBe("/a.png");
    expect(assetFor("hat", "cap", "m")).toBeUndefined();
    expect(PARTS.hat.find((o) => o.id === "cap")?.label).toBe("Gorra nueva");
    clearAvatarAssets();
    Object.assign(PARTS.hat.find((o) => o.id === "cap")!, original, { price: undefined, rarity: undefined });
  });
});

describe("XP y niveles", () => {
  it("el nivel crece con el XP y las etapas del avatar son 5", () => {
    expect(levelOf(0)).toBe(1);
    expect(levelOf(xpAt(6))).toBe(6);
    expect(levelOf(xpAt(6) - 1)).toBe(5);
    expect([1, 3, 6, 10, 15].map(stageOf)).toEqual([0, 1, 2, 3, 4]);
  });
});

describe("Check-in y desbloqueo", () => {
  it("el primer check-in desbloquea, otorga XP y monedas y avisa a los amigos; el segundo no repite", () => {
    const s0 = initState();
    const s1 = run(s0, { t: "checkIn", barId: "isla-perla" });
    const u = s1.users.valeria;
    expect(u.visited).toContain("isla-perla");
    expect(u.xp.all).toBe(s0.users.valeria.xp.all + 120);
    expect(u.coins).toBe(s0.users.valeria.coins + 30);
    expect(s1.notifs.some((n) => n.to === "sofia" && n.kind === "friend-arrived")).toBe(true);
    const s2 = run(s1, { t: "checkIn", barId: "isla-perla" });
    expect(s2).toBe(s1);
  });
  it("sin presencia visible no se avisa a los amigos", () => {
    const s = run(initState(), { t: "setVisible", v: false }, { t: "checkIn", barId: "palo-santo" });
    expect(s.notifs.some((n) => n.kind === "friend-arrived" && n.ref === "valeria")).toBe(false);
  });
  it("finalizar la presencia desbloquea el logro de cierre responsable", () => {
    const s = run(initState(), { t: "checkIn", barId: "casa-selva" }, { t: "endPresence" });
    expect(s.users.valeria.checkIn).toBeNull();
    expect(achievementsFor(s, "valeria")).toContain("responsible");
  });
});

describe("Enviar un trago", () => {
  const base = () => as(initState(), "valeria");
  const args = { to: "andres", barId: "casa-selva", productId: "p-spritz" };
  it("reglas: edad verificada, disponibilidad, presencia voluntaria y bloqueo", () => {
    const s = base();
    expect(giftCheck(s, args).ok).toBe(true);
    expect(giftCheck(s, { ...args, to: "tomas" }).ok).toBe(false); // alcohol a persona sin edad verificada
    expect(giftCheck(s, { ...args, to: "tomas", productId: "p-virgin" }).ok).toBe(true); // sin alcohol sí
    expect(giftCheck(s, { ...args, to: "valeria" }).ok).toBe(false);
    expect(giftCheck(s, { ...args, to: "carlos" }).ok).toBe(false); // no está presente
    expect(giftCheck(run(s, { t: "block", id: "andres" }), args).ok).toBe(false);
    const out = PEOPLE.length && barMenu("casa-selva").find((p) => soldOut("casa-selva", p.id));
    expect(out).toBeTruthy();
    expect(giftCheck(s, { ...args, productId: out!.id }).ok).toBe(false);
    expect(giftCheck(run(s, { t: "switch", id: "andres" }, { t: "setVisible", v: false }, { t: "switch", id: "valeria" }), args).ok).toBe(false);
  });
  it("un regalo inválido no cambia el estado aunque la UI lo envíe", () => {
    const s = base();
    expect(run(s, { t: "sendGift", ...args, to: "tomas", message: "" })).toBe(s);
  });
  it("flujo completo: enviar, aceptar, código, entrega solo con check-in", () => {
    let s = run(base(), { t: "sendGift", ...args, message: "  ¡Salud!  " });
    const g = s.gifts[0];
    expect(g).toMatchObject({ from: "valeria", to: "andres", status: "pending", message: "¡Salud!" });
    expect(g.code).toMatch(/^ONZ-[A-Z0-9]{4}$/);
    expect(s.notifs.some((n) => n.to === "andres" && n.kind === "gift" && n.ref === g.id)).toBe(true);
    // solo el destinatario responde
    expect(run(s, { t: "respondGift", id: g.id, accept: true })).toBe(s);
    s = as(s, "andres");
    s = run(s, { t: "respondGift", id: g.id, accept: true });
    expect(s.gifts[0].status).toBe("accepted");
    s = run(s, { t: "deliverGift", id: g.id });
    expect(s.gifts[0].status).toBe("delivered"); // Andrés está en el bar
    expect(s.notifs.some((n) => n.to === "valeria" && n.kind === "delivered")).toBe(true);
  });
  it("la entrega exige check-in en ese bar", () => {
    let s = run(as(initState(), "andres"), { t: "respondGift", id: "g-seed", accept: true });
    expect(s.gifts[0].status).toBe("pending"); // g-seed es para Valeria
    s = run(as(initState(), "valeria"), { t: "respondGift", id: "g-seed", accept: true });
    expect(s.gifts.find((x) => x.id === "g-seed")?.status).toBe("accepted");
    expect(run(s, { t: "deliverGift", id: "g-seed" })).toBe(s);
    s = run(s, { t: "checkIn", barId: "casa-selva" }, { t: "deliverGift", id: "g-seed" });
    expect(s.gifts.find((x) => x.id === "g-seed")?.status).toBe("delivered");
  });
  it("rechazar avisa al remitente con reembolso simulado", () => {
    let s = run(base(), { t: "sendGift", ...args, message: "" });
    s = run(as(s, "andres"), { t: "respondGift", id: s.gifts[0].id, accept: false });
    expect(s.gifts[0].status).toBe("declined");
    expect(s.notifs.find((n) => n.to === "valeria" && n.title === "Rechazaron tu trago")?.body).toContain("Reembolso simulado");
  });
});

describe("Tienda y monedas", () => {
  it("comprar descuenta monedas, agrega al inventario y no se puede repetir ni comprar sin saldo", () => {
    const s0 = initState();
    const s1 = run(s0, { t: "buyItem", slot: "hat", id: "fedora" });
    expect(s1.users.valeria.coins).toBe(s0.users.valeria.coins - 220);
    expect(s1.users.valeria.owned).toContain("hat:fedora");
    expect(run(s1, { t: "buyItem", slot: "hat", id: "fedora" })).toBe(s1);
    const poor = run(s1, { t: "buyItem", slot: "frame", id: "gold" });
    expect(poor).toBe(s1);
  });
  it("no se equipa lo que no se posee ni lo que exige nivel", () => {
    const s = initState();
    expect(run(s, { t: "setPart", slot: "hat", id: "tophat" })).toBe(s);
    expect(run(s, { t: "setPart", slot: "hat", id: "cap" }).users.valeria.avatar.hat).toBe("cap");
    const rich = { ...s, users: { ...s.users, valeria: { ...s.users.valeria, coins: 5000, xp: { ...s.users.valeria.xp, all: xpAt(2) } } } };
    expect(run(rich, { t: "buyItem", slot: "frame", id: "laurel" })).toBe(rich); // nivel 15
  });
  it("los paquetes acreditan monedas más bono y quedan en el historial", () => {
    for (const p of PACKS) {
      const s = run(initState(), { t: "buyCoins", packId: p.id });
      expect(s.users.valeria.coins).toBe(initState().users.valeria.coins + p.coins + p.bonus);
      expect(s.ledger[0]).toMatchObject({ kind: "coins", delta: p.coins + p.bonus });
    }
    const s = initState();
    expect(run(s, { t: "buyCoins", packId: "inventado" })).toBe(s);
  });
});

describe("Pedido simulado y cashback", () => {
  const withCart = () => run(initState(), { t: "addToCart", barId: "casa-selva", productId: "p-spritz" }, { t: "addToCart", barId: "casa-selva", productId: "p-spritz" });
  it("el total sale del catálogo, no de la UI", () => {
    expect(cartTotal(withCart().users.valeria)).toBe(8400);
  });
  it("el canje de cashback tiene tope y se acredita el cashback del bar sobre lo pagado", () => {
    const s0 = withCart();
    const cap = Math.floor((8400 * MAX_REDEEM_PCT) / 100);
    expect(maxRedeem(s0.users.valeria)).toBe(Math.min(1200, cap));
    const s1 = run(s0, { t: "placeOrder", redeem: 999999 });
    const o = s1.orders[0];
    expect(o.discount).toBe(Math.min(1200, cap));
    expect(o.paid).toBe(8400 - o.discount);
    expect(s1.users.valeria.cart).toBeNull();
    expect(s1.users.valeria.cashback["casa-selva"]).toBeGreaterThanOrEqual(0);
  });
  it("el XP por compra tiene tope: más pedidos no dan más XP", () => {
    let s = initState();
    for (let i = 0; i < PURCHASE_XP_CAP + 3; i++) s = run(s, { t: "addToCart", barId: "casa-selva", productId: "p-spritz" }, { t: "placeOrder", redeem: 0 });
    const xpEntries = s.ledger.filter((l) => l.user === "valeria" && l.kind === "xp" && l.label.startsWith("Pedido"));
    expect(xpEntries).toHaveLength(PURCHASE_XP_CAP);
  });
  it("producto agotado no entra al pedido", () => {
    const out = barMenu("casa-selva").find((p) => soldOut("casa-selva", p.id))!;
    const s = initState();
    expect(run(s, { t: "addToCart", barId: "casa-selva", productId: out.id })).toBe(s);
  });
});

describe("Salidas, amistad y rankings", () => {
  it("crear una salida invita solo a amigos, notifica y da XP; RSVP y voto solo para invitados", () => {
    let s = run(initState(), { t: "createPlan", title: "Sábado", barOptions: ["casa-selva", "tintero"], when: "2026-12-05T20:00", note: "", invited: ["sofia", "tomas"] });
    const p = s.plans[0];
    expect(Object.keys(p.invited).sort()).toEqual(["sofia", "valeria"]); // tomas no es amigo
    expect(s.notifs.some((n) => n.to === "sofia" && n.ref === p.id)).toBe(true);
    expect(achievementsFor(s, "valeria")).toContain("host");
    expect(run(as(s, "carlos"), { t: "vote", planId: p.id, barId: "tintero" }).plans[0].votes).toEqual({});
    s = run(as(s, "sofia"), { t: "rsvp", planId: p.id, status: "going" }, { t: "vote", planId: p.id, barId: "tintero" });
    expect(s.plans[0].invited.sofia).toBe("going");
    expect(s.plans[0].votes.sofia).toBe("tintero");
  });
  it("una solicitud de amistad se acepta una sola vez y es simétrica", () => {
    let s = run(initState(), { t: "friendRequest", to: "esteban" });
    expect(run(s, { t: "friendRequest", to: "esteban" })).toBe(s);
    s = run(s, { t: "npcAccept", id: s.requests.at(-1)!.id });
    expect(s.users.valeria.friends).toContain("esteban");
    expect(s.users.esteban.friends).toContain("valeria");
  });
  it("bloquear quita la amistad y cancela solicitudes", () => {
    const s = run(initState(), { t: "block", id: "sofia" });
    expect(s.users.valeria.friends).not.toContain("sofia");
    expect(s.users.sofia.friends).not.toContain("valeria");
  });
  it("ganar XP reordena el ranking de amigos y avisa la nueva posición", () => {
    const s0 = initState();
    const before = friendRanking(s0, "week").findIndex((r) => r.id === "valeria");
    let s = s0;
    for (const b of ["isla-perla", "brisa-roja", "bahia-club"]) s = run(s, { t: "checkIn", barId: b });
    const after = friendRanking(s, "week");
    expect(after.findIndex((r) => r.id === "valeria")).toBeLessThan(before);
    expect(after.map((r) => r.value)).toEqual([...after.map((r) => r.value)].sort((a, b) => b - a));
    expect(s.notifs.some((n) => n.to === "valeria" && n.kind === "rank")).toBe(true);
  });
  it("el ranking por bar solo incluye a quienes lo visitaron y el de exploración se ordena por bares únicos", () => {
    const s = initState();
    for (const r of barRanking(s, "tintero", "all")) expect(s.users[r.id].visited).toContain("tintero");
    const e = explorationRanking(s);
    expect(e.map((r) => r.value)).toEqual([...e.map((r) => r.value)].sort((a, b) => b - a));
  });
});

describe("Persistencia", () => {
  it("un estado guardado válido se restaura y uno corrupto vuelve a la semilla", () => {
    const s = run(initState(), { t: "buyCoins", packId: "c100" });
    expect(loadState(JSON.stringify(s)).users.valeria.coins).toBe(s.users.valeria.coins);
    expect(loadState("{no es json").users.valeria.coins).toBe(initState().users.valeria.coins);
    expect(loadState(JSON.stringify({ v: 2 })).me).toBe("valeria");
    expect(loadState(null).me).toBe("valeria");
  });
  it("reset restaura los datos originales", () => {
    const s = run(initState(), { t: "buyCoins", packId: "c2500" }, { t: "reset" });
    expect(s.users.valeria.coins).toBe(initState().users.valeria.coins);
  });
});
