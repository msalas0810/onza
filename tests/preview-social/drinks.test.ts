import { describe, expect, it } from "vitest";
import { dateStr, daysAgo, duplicateCandidates, historyByDay, kindOfProduct, totalsFor } from "@/features/preview-social/drinks";
import { PRODUCTS, product } from "@/features/preview-social/data";
import { initState, reduce, type Action, type State } from "@/features/preview-social/store";

const run = (s: State, ...a: Action[]) => a.reduce(reduce, s);
const today = () => dateStr();
const me = (s: State) => totalsFor(s, "valeria", { date: today() });
const cart = (s: State, ...ids: [string, number][]) => ids.reduce((acc, [id, n]) => { for (let i = 0; i < n; i++) acc = run(acc, { t: "addToCart", barId: "casa-selva", productId: id }); return acc; }, s);

describe("Contador de drinks · semilla", () => {
  it("Valeria llega con 5 registrados hoy: 3 por pedido ONZA y 2 agregados por ella", () => {
    const t = me(initState());
    expect(t).toMatchObject({ total: 5, order: 3, manual: 2 });
  });
  it("hay historial de días anteriores, y Carlos tiene una publicación en el feed que se alimenta de sus registros", () => {
    const s = initState();
    expect(historyByDay(s, "valeria").length).toBeGreaterThanOrEqual(4);
    expect(s.shares.find((x) => x.id === "sh-carlos")?.user).toBe("carlos");
    expect(totalsFor(s, "carlos", { date: today() }).total).toBe(3);
  });
});

describe("Pedido ONZA → contador automático", () => {
  it("2 cervezas + 1 gin tonic suman 3 y quedan con origen Pedido ONZA, bar, producto y fecha", () => {
    const s0 = initState();
    const s1 = run(cart(s0, ["p-lager", 2], ["p-gt2", 1]), { t: "placeOrder", redeem: 0, at: `${today()}T22:00` });
    expect(me(s1).total).toBe(me(s0).total + 3);
    const logs = s1.drinks.filter((l) => l.orderId === s1.orders[0].id).sort((a, b) => (a.productId! < b.productId! ? 1 : -1));
    expect(logs.map((l) => [l.productId, l.qty, l.source, l.barId, l.at])).toEqual([["p-lager", 2, "order", "casa-selva", `${today()}T22:00`], ["p-gt2", 1, "order", "casa-selva", `${today()}T22:00`]]);
    expect(logs.map((l) => l.kind)).toEqual(["beer", "cocktail"]);
  });
  it("la comida no cuenta como drink", () => {
    expect(kindOfProduct(product("p-tabla")!)).toBeNull();
    const s0 = initState();
    const s1 = run(cart(s0, ["p-tabla", 2], ["p-virgin", 1]), { t: "placeOrder", redeem: 0 });
    expect(me(s1).total).toBe(me(s0).total + 1);
    expect(me(s1).zero).toBe(me(s0).zero + 1);
    expect(PRODUCTS.filter((p) => p.drink === false).length).toBeGreaterThan(0);
  });
  it("un pago fallido no registra nada y no acredita nada", () => {
    const s0 = cart(initState(), ["p-lager", 2]);
    const s1 = run(s0, { t: "failOrder" });
    expect(s1.drinks).toEqual(s0.drinks);
    expect(s1.orders[0].status).toBe("failed");
    expect(s1.users.valeria.coins).toBe(s0.users.valeria.coins);
    expect(s1.users.valeria.cart).not.toBeNull();
  });
  it("la devolución anula los registros una sola vez y revierte cashback y monedas", () => {
    const s0 = initState();
    const s1 = run(cart(s0, ["p-lager", 2]), { t: "placeOrder", redeem: 0 });
    const id = s1.orders[0].id;
    const s2 = run(s1, { t: "cancelOrder", orderId: id });
    expect(me(s2).total).toBe(me(s0).total);
    expect(s2.orders[0].status).toBe("refunded");
    expect(s2.users.valeria.coins).toBe(s0.users.valeria.coins + (s1.users.valeria.coins - s0.users.valeria.coins) - s1.orders[0].coins);
    expect(run(s2, { t: "cancelOrder", orderId: id })).toBe(s2); // idempotente
    expect(s2.drinks.filter((l) => l.orderId === id).every((l) => l.status === "voided")).toBe(true);
  });
  it("«No lo tomé yo» saca el registro del contador sin tocar el pedido", () => {
    const s0 = initState();
    const log = s0.drinks.find((l) => l.user === "valeria" && l.source === "order" && dateStr() === l.at.slice(0, 10))!;
    const s1 = run(s0, { t: "excludeLog", id: log.id });
    expect(me(s1).total).toBe(me(s0).total - log.qty);
    expect(s1.orders.find((o) => o.id === log.orderId)?.status).toBe("paid");
    expect(me(run(s1, { t: "excludeLog", id: log.id })).total).toBe(me(s0).total);
  });
});

describe("Registro manual", () => {
  it("suma al instante, con origen manual, sin cashback, monedas, XP ni transacciones", () => {
    const s0 = initState();
    const s1 = run(s0, { t: "addDrink", kind: "wine", qty: 3 });
    expect(me(s1)).toMatchObject({ total: 8, manual: 5, order: 3 });
    expect(s1.users.valeria.coins).toBe(s0.users.valeria.coins);
    expect(s1.users.valeria.xp).toEqual(s0.users.valeria.xp);
    expect(s1.users.valeria.cashback).toEqual(s0.users.valeria.cashback);
    expect(s1.ledger).toEqual(s0.ledger);
    expect(s1.orders).toEqual(s0.orders);
  });
  it("no hay tope comercial: cantidades grandes valen, pero no inválidas ni futuras", () => {
    const s0 = initState();
    expect(me(run(s0, { t: "addDrink", kind: "beer", qty: 250 })).total).toBe(255);
    for (const bad of [0, -2, 10001, Number.NaN]) expect(run(s0, { t: "addDrink", kind: "beer", qty: bad })).toBe(s0);
    expect(run(s0, { t: "addDrink", kind: "beer", qty: 1, at: "2999-01-01T10:00" })).toBe(s0);
    expect(run(s0, { t: "addDrink", kind: "nope" as never, qty: 1 })).toBe(s0);
  });
  it("permite fechas anteriores (incluso de antes de usar ONZA) y las muestra en su día", () => {
    const s = run(initState(), { t: "addDrink", kind: "cocktail", qty: 2, at: `${daysAgo(400)}T20:00`, barId: "inventado" });
    const day = historyByDay(s, "valeria").find((d) => d.date === daysAgo(400))!;
    expect(day.totals.total).toBe(2);
    expect(s.drinks[0].barId).toBeUndefined(); // establecimiento inexistente se descarta
    expect(me(s).total).toBe(5); // hoy no cambia
  });
  it("se edita y se elimina, pero solo los registros manuales propios", () => {
    let s = run(initState(), { t: "addDrink", kind: "shot", qty: 1, name: "  Shot raro  " });
    const id = s.drinks[0].id;
    expect(s.drinks[0].name).toBe("Shot raro");
    s = run(s, { t: "editDrink", id, patch: { qty: 4, kind: "spirit" } });
    expect(s.drinks.find((l) => l.id === id)).toMatchObject({ qty: 4, kind: "spirit" });
    expect(run(s, { t: "editDrink", id, patch: { qty: 0 } })).toBe(s);
    const orderLog = s.drinks.find((l) => l.source === "order" && l.user === "valeria")!;
    expect(run(s, { t: "editDrink", id: orderLog.id, patch: { qty: 99 } })).toBe(s);
    expect(run(s, { t: "deleteDrink", id: orderLog.id })).toBe(s);
    const other = s.drinks.find((l) => l.user === "sofia")!;
    expect(run(s, { t: "deleteDrink", id: other.id })).toBe(s);
    expect(me(run(s, { t: "deleteDrink", id })).total).toBe(5);
  });
  it("evita duplicados: detecta un pedido ONZA del mismo tipo y día, y «mismo pedido» no suma", () => {
    const s = initState();
    expect(duplicateCandidates(s, "valeria", { kind: "beer", at: `${today()}T23:00`, barId: "casa-selva" })).toHaveLength(1);
    expect(duplicateCandidates(s, "valeria", { kind: "beer", at: `${today()}T23:00`, barId: "marea-alta" })).toHaveLength(0);
    expect(duplicateCandidates(s, "valeria", { kind: "wine", at: `${today()}T23:00` })).toHaveLength(0);
    expect(run(s, { t: "addDrink", kind: "beer", qty: 2, sameOrder: true })).toBe(s);
  });
  it("las categorías separan con alcohol, sin alcohol y otras", () => {
    const s = run(initState(), { t: "addDrink", kind: "zero", qty: 2 }, { t: "addDrink", kind: "other", qty: 1 });
    const t = me(s);
    expect(t.zero).toBe(2);
    expect(t.other).toBe(1);
    expect(t.alcohol + t.zero + t.other).toBe(t.total);
  });
  it("solo se vinculan salidas propias y compañeros que son amigos", () => {
    const s = run(initState(), { t: "addDrink", kind: "beer", qty: 1, planId: "plan-seed", companions: ["sofia", "tomas"] });
    expect(s.drinks[0].planId).toBe("plan-seed");
    expect(s.drinks[0].companions).toEqual(["sofia"]);
    expect(run(initState(), { t: "switch", id: "tomas" }, { t: "addDrink", kind: "beer", qty: 1, planId: "plan-seed" }).drinks[0].planId).toBeUndefined();
    expect(totalsFor(s, "valeria", { planId: "plan-seed" }).total).toBe(1);
  });
});

describe("Compartir", () => {
  const show = { count: true, drink: true, place: true, photo: false, people: true, avatar: true };
  it("la publicación del feed se actualiza al agregar registros nuevos", () => {
    const s0 = run(initState(), { t: "shareNight", as: "feed", show, people: ["sofia", "tomas"], barId: "casa-selva" });
    const sh = s0.shares[0];
    expect(s0.posts[0]).toMatchObject({ kind: "drinks", who: "valeria", ref: sh.id });
    expect(sh.people).toEqual(["sofia"]);
    const before = totalsFor(s0, "valeria", { date: sh.date }).total;
    const s1 = run(s0, { t: "addDrink", kind: "beer", qty: 2 });
    expect(totalsFor(s1, "valeria", { date: sh.date }).total).toBe(before + 2);
    expect(s1.shares[0]).toEqual(sh); // la publicación guarda qué mostrar, no copias del total
  });
  it("Drink Story crea una historia vinculada y la tarjeta externa no publica nada", () => {
    const s = run(initState(), { t: "shareNight", as: "story", show, people: [] });
    expect(s.stories[0]).toMatchObject({ who: "valeria", shareId: s.shares[0].id });
    const c = run(initState(), { t: "shareNight", as: "card", show, people: [] });
    expect(c.posts).toHaveLength(initState().posts.length);
    expect(c.stories).toHaveLength(initState().stories.length);
  });
  it("el contador personal no entra en ningún ranking ni da XP", () => {
    const s0 = initState();
    const s1 = run(s0, { t: "addDrink", kind: "beer", qty: 500 });
    expect(s1.users.valeria.xp).toEqual(s0.users.valeria.xp);
    expect(run(s1, { t: "setShareCounter", v: false }).users.valeria.shareCounter).toBe(false);
  });
});

describe("Datos de ejemplo", () => {
  it("ningún registro de ejemplo queda en el futuro, sea la hora que sea", () => {
    const s = initState();
    const d = new Date();
    const now = `${dateStr()}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    for (const l of s.drinks) expect(l.at <= now, `${l.name} ${l.at}`).toBe(true);
  });
});
