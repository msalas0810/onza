"use client";
import { newId } from "@/lib/new-id";
import { Check, Coins, Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { coinsApi, gameApi } from "@/features/game/client-api";
import { AvatarView, ItemThumb } from "@/features/game/components/avatar-view";
import { RARITY_LABELS, SLOT_LABELS, SLOTS, type AvatarCard, type AvatarMe, type CoinPackages, type EquippedItem, type Slot, type StoreView } from "@/features/game/types";
import { money } from "./api";
import { Note } from "./ui";

const SKINS = [["tone-1", "#f1c9a5"], ["tone-2", "#d9a679"], ["tone-3", "#b97c52"], ["tone-4", "#8d5a3b"], ["tone-5", "#5e3a26"]] as const;
const BODIES = [["a", "Complexión A"], ["b", "Complexión B"]] as const;
type Msg = { tone: "ok" | "danger"; text: string } | null;

/** Editor del avatar: base, piezas que ya tenés y privacidad. Vista previa inmediata; la base confirma cada cambio. */
export function AvatarStudio({ me, view = "avatar" }: { me: AvatarMe; view?: "avatar" | "inventario" }) {
  const router = useRouter();
  const [base, setBase] = useState(me.base);
  const [equipped, setEquipped] = useState(me.equipped);
  const [slot, setSlot] = useState<Slot>(SLOTS.find((s) => me.owned.some((o) => o.category === s)) ?? "hair");
  const [presence, setPresence] = useState(me.presence);
  const [rankings, setRankings] = useState(me.show_in_rankings);
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const owned = me.owned.filter((o) => o.category === slot);
  const run = async (body: Record<string, unknown>, ok: string, undo: () => void) => {
    setBusy(true);
    setMsg(null);
    const r = await gameApi(body);
    setBusy(false);
    if (!r.ok) { undo(); return setMsg({ tone: "danger", text: r.message }); }
    setMsg({ tone: "ok", text: ok });
    router.refresh();
  };
  const changeBase = (next: AvatarCard["base"]) => { const prev = base; setBase(next); run({ action: "base", skin: next.skin, body: next.body }, "Avatar actualizado.", () => setBase(prev)); };
  const equip = (s: Slot, item: EquippedItem | null) => {
    const prev = equipped;
    setEquipped((e) => { const n = { ...e }; if (item) n[s] = item; else delete n[s]; return n; });
    run({ action: "equip", slot: s, itemId: item?.item_id ?? null }, item ? `${item.name} equipado.` : "Pieza quitada.", () => setEquipped(prev));
  };
  return (
    <div className="sx-stack">
      <div className="sx-hero sx-sticky"><AvatarView card={{ base, equipped }} size={170} label="Vista previa de tu avatar" /></div>
      {msg && <Note tone={msg.tone}>{msg.text}</Note>}
      {view === "avatar" && (
      <section className="sx-card sx-stack sx-tight" aria-labelledby="base-t">
        <h2 id="base-t" className="sx-h">Base</h2>
        <div className="sx-row sx-wrap" role="group" aria-label="Tono de piel">{SKINS.map(([id, color]) => <button key={id} className="sx-swatch" style={{ background: color }} aria-pressed={base.skin === id} aria-label={`Tono ${id.slice(-1)}`} disabled={busy} onClick={() => changeBase({ ...base, skin: id })} />)}</div>
        <div className="sx-row sx-wrap" role="group" aria-label="Complexión">{BODIES.map(([id, label]) => <button key={id} className="sx-chip" aria-pressed={base.body === id} disabled={busy} onClick={() => changeBase({ ...base, body: id })}>{label}</button>)}</div>
      </section>
      )}
      {view === "inventario" && (
      <section className="sx-stack sx-tight" aria-labelledby="items-t">
        <h2 id="items-t" className="sx-h">Inventario</h2>
        <nav className="sx-nav" aria-label="Categorías">{SLOTS.map((s) => <button key={s} className="sx-chip" aria-pressed={slot === s} onClick={() => setSlot(s)}>{SLOT_LABELS[s]}{me.owned.some((o) => o.category === s) ? "" : " ·"}</button>)}</nav>
        {owned.length === 0 ? <p className="sx-empty">No tenés piezas de {SLOT_LABELS[slot].toLowerCase()}. <a href="/avatar?vista=tienda">Ir a la tienda</a></p> : (
          <div className="sx-items">
            {equipped[slot] && <button className="sx-item sx-btn-ghost" style={{ cursor: "pointer", color: "inherit", font: "inherit" }} disabled={busy} onClick={() => equip(slot, null)}>Quitar {SLOT_LABELS[slot].toLowerCase()}</button>}
            {owned.map((o) => {
              const on = equipped[slot]?.item_id === o.item_id;
              return (
                <button key={o.item_id} className="sx-item" data-on={on} aria-pressed={on} disabled={busy || on} style={{ cursor: "pointer", color: "inherit", font: "inherit", textAlign: "left" }}
                  onClick={() => equip(slot, { item_id: o.item_id, sku: o.sku, name: o.name, rarity: o.rarity, asset_ref: o.asset_ref, preview_ref: o.preview_ref })}>
                  <ItemThumb slot={slot} look={o} size={80} /><strong className="sx-sm">{o.name}</strong><span className="sx-rar" data-r={o.rarity}>{RARITY_LABELS[o.rarity]}</span>{on && <span className="sx-pill sx-pill-ok"><Check size={12} aria-hidden="true" />Puesto</span>}
                </button>
              );
            })}
          </div>
        )}
      </section>
      )}
      {view === "avatar" && (
      <section className="sx-card sx-stack sx-tight" aria-labelledby="priv-t">
        <h2 id="priv-t" className="sx-h">Privacidad</h2>
        <label className="sx-field"><span>Quién puede ver que estás en un bar</span>
          <select className="sx-input" value={presence} disabled={busy} onChange={(e) => { const prev = presence; const v = e.target.value as AvatarMe["presence"]; setPresence(v); run({ action: "privacy", presence: v, showInRankings: rankings }, "Privacidad guardada.", () => setPresence(prev)); }}>
            <option value="friends">Mis amistades</option><option value="everyone">Todos en el bar</option><option value="nobody">Nadie</option>
          </select></label>
        <label className="sx-check"><input type="checkbox" checked={rankings} disabled={busy} onChange={(e) => { const prev = rankings; setRankings(e.target.checked); run({ action: "privacy", presence, showInRankings: e.target.checked }, "Privacidad guardada.", () => setRankings(prev)); }} /><span><strong>Aparecer en el ranking de cada bar</strong><span className="sx-muted sx-sm sx-block">Si lo apagás, no aparecés en las clasificaciones por local.</span></span></label>
      </section>
      )}
    </div>
  );
}

/** Tienda: se compra solo con Avatar Coins (nunca con dinero ni cashback). «Probar» muestra la pieza sin comprarla. */
export function StoreStudio({ me, store, packages }: { me: AvatarMe; store: StoreView; packages: CoinPackages }) {
  const router = useRouter();
  const [cat, setCat] = useState<Slot | "all">("all");
  const [tryOn, setTryOn] = useState<Partial<Record<Slot, EquippedItem>>>({});
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState("");
  const items = useMemo(() => store.items.filter((i) => cat === "all" || i.category === cat), [store.items, cat]);
  const cats = SLOTS.filter((s) => store.items.some((i) => i.category === s));
  const act = async (key: string, call: () => Promise<{ ok: boolean; message?: string }>, ok: string) => {
    setBusy(key);
    setMsg(null);
    const r = await call();
    setBusy("");
    if (!r.ok) return setMsg({ tone: "danger", text: r.message ?? "No se pudo." });
    setMsg({ tone: "ok", text: ok });
    router.refresh();
  };
  return (
    <div className="sx-stack">
      <div className="sx-hero sx-sticky">
        <AvatarView card={{ base: me.base, equipped: { ...me.equipped, ...tryOn } }} size={150} label="Vista previa en la tienda" />
        <div className="sx-row sx-wrap" style={{ justifyContent: "center" }}><span className="sx-chip-bal" data-kind="coins"><Coins size={14} aria-hidden="true" />{store.coins} Avatar Coins</span><span className="sx-pill">Nivel {store.level}</span>{Object.keys(tryOn).length > 0 && <button className="sx-btn sx-btn-ghost sx-btn-sm" onClick={() => setTryOn({})}>Quitar pruebas</button>}</div>
      </div>
      {msg && <Note tone={msg.tone}>{msg.text}</Note>}
      <nav className="sx-nav" aria-label="Categorías"><button className="sx-chip" aria-pressed={cat === "all"} onClick={() => setCat("all")}>Todo</button>{cats.map((s) => <button key={s} className="sx-chip" aria-pressed={cat === s} onClick={() => setCat(s)}>{SLOT_LABELS[s]}</button>)}</nav>
      {items.length === 0 ? <p className="sx-empty">No hay artículos en esta categoría.</p> : (
        <div className="sx-items">
          {items.map((i) => {
            const look = { item_id: i.item_id, sku: i.sku, name: i.name, rarity: i.rarity, asset_ref: i.asset_ref, preview_ref: i.preview_ref };
            const trying = tryOn[i.category]?.item_id === i.item_id;
            const short = i.price_coins - store.coins;
            return (
              <article key={i.item_id} className="sx-item" data-on={i.equipped}>
                <ItemThumb slot={i.category} look={i} size={96} />
                <strong className="sx-sm">{i.name}</strong>
                <span className="sx-row sx-wrap"><span className="sx-rar" data-r={i.rarity}>{RARITY_LABELS[i.rarity]}</span><span className="sx-xs sx-muted">{SLOT_LABELS[i.category]}</span></span>
                <span className="sx-row"><Coins size={14} aria-hidden="true" /><strong>{i.price_coins}</strong></span>
                {i.locked_by_level && !i.owned && <span className="sx-pill sx-pill-warn"><Lock size={12} aria-hidden="true" />Nivel {i.min_level}</span>}
                {i.owned ? (
                  <button className="sx-btn sx-btn-sm" disabled={!!busy || i.equipped} onClick={() => act(i.item_id, () => gameApi({ action: "equip", slot: i.category, itemId: i.item_id }), `${i.name} equipado.`)}>{i.equipped ? "Equipado" : "Equipar"}</button>
                ) : (
                  <>
                    <button className="sx-btn sx-btn-ghost sx-btn-sm" aria-pressed={trying} onClick={() => setTryOn((t) => { const n = { ...t }; if (trying) delete n[i.category]; else n[i.category] = look; return n; })}>{trying ? "Probando" : "Probar"}</button>
                    {i.exclusive ? <span className="sx-pill sx-pill-accent">Exclusivo · se consigue con logros o eventos</span> : (
                      <>
                        <button className="sx-btn sx-btn-sm" disabled={!!busy || i.locked_by_level || short > 0} onClick={() => act(i.item_id, () => gameApi({ action: "buy", itemId: i.item_id }), `Compraste ${i.name}. Ya está en tus piezas.`)}>Comprar</button>
                        {short > 0 && !i.locked_by_level && <span className="sx-xs sx-muted">Te faltan {short} monedas</span>}
                      </>
                    )}
                  </>
                )}
              </article>
            );
          })}
        </div>
      )}
      <section className="sx-card sx-stack sx-tight" aria-labelledby="pk-t">
        <h2 id="pk-t" className="sx-h">Comprar Avatar Coins</h2>
        {!packages.purchases_enabled ? <Note tone="warn">La compra de monedas no está disponible ahora. Ganás monedas con pedidos entregados, logros e invitaciones.</Note> : (
          <>
            <div className="sx-items">
              {packages.packages.map((p) => (
                <button key={p.code} className="sx-item" style={{ cursor: "pointer", color: "inherit", font: "inherit" }} disabled={!!busy} onClick={() => act(p.code, () => coinsApi({ package: p.code, idempotency: `${p.code}-${newId()}` }), "Compra simulada acreditada: no se cobró nada.")}>
                  <strong style={{ fontSize: 22 }}>{p.coins + p.bonus_coins}</strong><span className="sx-xs sx-muted">{p.bonus_coins ? `${p.coins} + ${p.bonus_coins} de regalo` : "monedas"}</span><span className="sx-pill">{money(p.price_minor)}</span>
                </button>
              ))}
            </div>
            <p className="sx-muted sx-xs" style={{ margin: 0 }}>Pago simulado: no se cobra nada ni se piden datos de tarjeta.</p>
          </>
        )}
      </section>
    </div>
  );
}
