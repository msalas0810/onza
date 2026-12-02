"use client";
import { Check, Gift, MapPin, Trash2, UserPlus, Wine, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AvatarView } from "@/features/game/components/avatar-view";
import type { AvatarCard } from "@/features/game/types";
import { checkinMinutes, type Gift as GiftT } from "@/features/social/types";
import { socialApi } from "./api";
import { GiftSheet } from "./gift-sheet";
import type { AmigosData } from "./server/data";
import { StoryComposerSheet, StoryRow } from "./stories";
import { Note } from "./ui";

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("es-CR", { hour: "numeric", minute: "2-digit" });
const fallbackCard = (id: string, username: string): AvatarCard => ({ user_id: id, username, level: 1, base: { skin: "tone-2", body: "a" }, equipped: {} });

export function AmigosHome({ data, invite }: { data: AmigosData; invite?: string }) {
  const router = useRouter();
  const { overview, me, gifts, stories, cards, wallet, venues, products, drinks, drinkFriends } = data;
  const [msg, setMsg] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);
  const [busy, setBusy] = useState("");
  const [handle, setHandle] = useState(invite ? `@${invite.replace(/^@/, "")}` : "");
  const [gift, setGift] = useState<{ to: AvatarCard; venue: { id: string; name: string } } | null>(null);
  const [compose, setCompose] = useState(false);
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [checkVenue, setCheckVenue] = useState(venues[0]?.id ?? "");
  const [minutes, setMinutes] = useState<(typeof checkinMinutes)[number]>(120);
  const [share, setShare] = useState(true);
  const [sharing, setSharing] = useState(overview.checkin?.share ?? false);
  const cardOf = (id: string, username: string) => cards[id] ?? fallbackCard(id, username);

  const act = async (key: string, body: Record<string, unknown>, ok: string) => {
    setBusy(key);
    setMsg(null);
    const r = await socialApi<{ gift?: { delivery_code?: string; id: string } }>(body);
    setBusy("");
    if (!r.ok) { setMsg({ tone: "danger", text: r.message }); return false; }
    if (r.result.gift?.delivery_code) setCodes((c) => ({ ...c, [r.result.gift!.id]: r.result.gift!.delivery_code! }));
    setMsg({ tone: "ok", text: ok });
    router.refresh();
    return true;
  };
  const venueName = (id: string) => venues.find((v) => v.id === id)?.name ?? "el local";
  const pendingIn = gifts.received.filter((g) => g.status === "pending" || g.status === "accepted");

  return (
    <div className="sx-stack">
      <section className="sx-hero sx-hero-row" aria-label="Tu perfil">
        <Link href="/avatar" aria-label="Editar tu avatar"><AvatarView card={me} size={72} label={`Tu avatar, @${me.username}`} /></Link>
        <div className="sx-grow sx-stack sx-tight">
          <div><span className="sx-muted sx-sm">Hola</span><h1 style={{ margin: 0, fontSize: 24 }}>{overview.me?.name ?? `@${me.username}`}</h1></div>
          <div className="sx-row sx-wrap">
            <Link className="sx-chip-bal" data-kind="xp" href="/juego">Nivel {wallet?.level ?? me.level}</Link>
            <Link className="sx-chip-bal" data-kind="coins" href="/tienda">{wallet?.coins ?? 0} Avatar Coins</Link>
          </div>
        </div>
      </section>

      {msg && <Note tone={msg.tone}>{msg.text}</Note>}

      {drinks && (
        <Link className="sx-card sx-row" href="/amigos?vista=drinks" style={{ textDecoration: "none", color: "inherit" }} aria-label={`Mi noche: ${drinks.total} drinks registrados hoy. Abrir Mis drinks`}>
          <span className="sx-chip-bal" data-kind="xp" style={{ fontSize: 22, padding: "8px 14px" }} aria-hidden="true">{drinks.total}</span>
          <span className="sx-grow"><strong>Mi noche</strong><span className="sx-muted sx-sm sx-block">{drinks.total === 1 ? "1 drink registrado" : `${drinks.total} drinks registrados`} · {drinks.order} por ONZA · {drinks.manual} agregados por mí</span></span>
          <span className="sx-btn sx-btn-sm">Agregar</span>
        </Link>
      )}

      {(pendingIn.length > 0 || gifts.sent.some((g) => g.status === "pending" || g.status === "awaiting_payment")) && (
        <section className="sx-stack sx-tight" aria-labelledby="gifts-t">
          <h2 id="gifts-t" className="sx-h">Tragos</h2>
          <ul className="sx-list">
            {pendingIn.map((g: GiftT) => (
              <li key={g.id} className="sx-card sx-stack sx-tight">
                <div className="sx-row">{g.from && <AvatarView card={g.from} size={40} label={`Avatar de @${g.from.username}`} />}<span className="sx-grow"><strong>@{g.from?.username} te envió un trago</strong><span className="sx-muted sx-sm sx-block">En {venueName(g.venue_id)}{g.message ? ` · “${g.message}”` : ""}</span></span><Gift size={20} aria-hidden="true" /></div>
                {g.status === "pending" ? (
                  <div className="sx-row sx-wrap">
                    <button className="sx-btn sx-btn-sm" disabled={!!busy} onClick={() => act(`a-${g.id}`, { action: "gift_respond", giftId: g.id, accept: true }, "Aceptaste el trago. Guardá el código para retirarlo.")}><Check size={16} aria-hidden="true" />Aceptar</button>
                    <button className="sx-btn sx-btn-ghost sx-btn-sm" disabled={!!busy} onClick={() => act(`d-${g.id}`, { action: "gift_respond", giftId: g.id, accept: false }, "Rechazaste el trago.")}><X size={16} aria-hidden="true" />Rechazar</button>
                  </div>
                ) : codes[g.id] ? (
                  <div className="sx-stack sx-tight" style={{ justifyItems: "center" }}><span className="sx-muted sx-sm">Código de entrega</span><span className="sx-code">{codes[g.id]}</span><span className="sx-muted sx-xs">Mostralo en la barra de {venueName(g.venue_id)}. Solo se muestra esta vez.</span></div>
                ) : <span className="sx-pill sx-pill-ok">Aceptado · retiralo en {venueName(g.venue_id)}</span>}
              </li>
            ))}
            {gifts.sent.filter((g) => g.status === "pending" || g.status === "awaiting_payment").map((g) => (
              <li key={g.id} className="sx-person"><Gift size={18} aria-hidden="true" /><span className="sx-grow"><strong>Enviaste un trago a @{g.to?.username}</strong><span className="sx-muted sx-sm">{g.status === "awaiting_payment" ? "Pendiente de pago" : "Esperando respuesta"} · vence {hhmm(g.expires_at)}</span></span>
                <button className="sx-btn sx-btn-ghost sx-btn-sm" disabled={!!busy} onClick={() => act(`c-${g.id}`, { action: "gift_cancel", giftId: g.id }, "Cancelaste el regalo.")}>Cancelar</button></li>
            ))}
          </ul>
        </section>
      )}

      <section className="sx-stack sx-tight" aria-labelledby="stories-t">
        <div className="sx-row"><h2 id="stories-t" className="sx-h sx-grow">Drink Stories</h2><Link className="sx-muted sx-sm" href="/historias">Ver todas</Link></div>
        <StoryRow stories={stories} me={me} onAdd={() => setCompose(true)} />
      </section>

      <section className="sx-card sx-stack sx-tight" aria-labelledby="checkin-t">
        <h2 id="checkin-t" className="sx-h">¿Dónde estás?</h2>
        {overview.checkin ? (
          <>
            <p style={{ margin: 0 }}><MapPin size={16} aria-hidden="true" /> Estás en <strong>{overview.checkin.venueName}</strong> hasta las {hhmm(overview.checkin.expiresAt)}.</p>
            <label className="sx-check"><input type="checkbox" checked={sharing} disabled={!!busy} onChange={async (e) => { const next = e.target.checked; setSharing(next); if (!(await act("share", { action: "share", share: next }, next ? "Tus amistades ven dónde estás." : "Dejaste de compartir dónde estás."))) setSharing(!next); }} /><span><strong>Mostrar a mis amistades dónde estoy</strong><span className="sx-muted sx-sm sx-block">Nunca tu ubicación exacta, solo el local.</span></span></label>
            <button className="sx-btn sx-btn-ghost" disabled={!!busy} onClick={() => act("out", { action: "checkout" }, "Terminaste tu presencia. ¡Buen camino!")}>Ya me fui</button>
          </>
        ) : venues.length === 0 ? <p className="sx-muted" style={{ margin: 0 }}>No hay locales abiertos ahora.</p> : (
          <>
            <label className="sx-field"><span>Local</span><select className="sx-input" value={checkVenue} onChange={(e) => setCheckVenue(e.target.value)}>{venues.map((v) => <option key={v.id} value={v.id}>{v.name}{v.zone ? ` · ${v.zone}` : ""}</option>)}</select></label>
            <label className="sx-field"><span>Por cuánto tiempo</span><select className="sx-input" value={minutes} onChange={(e) => setMinutes(Number(e.target.value) as (typeof checkinMinutes)[number])}>{checkinMinutes.map((m) => <option key={m} value={m}>{m / 60} {m === 60 ? "hora" : "horas"}</option>)}</select></label>
            <label className="sx-check"><input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} /><span>Mostrar a mis amistades dónde estoy</span></label>
            <button className="sx-btn" disabled={!!busy || !checkVenue} onClick={() => act("in", { action: "checkin", venueId: checkVenue, minutes, share }, "Listo, marcaste que estás acá.")}><MapPin size={16} aria-hidden="true" />Estoy acá</button>
          </>
        )}
      </section>

      <section className="sx-stack sx-tight" aria-labelledby="friends-t">
        <h2 id="friends-t" className="sx-h">Tus amistades ({overview.friends.length})</h2>
        {overview.friends.length === 0 ? <p className="sx-empty">Todavía no tenés amistades. Agregá a alguien por su usuario.</p> : (
          <ul className="sx-list">
            {overview.friends.map((f) => {
              const card = cardOf(f.id, f.username);
              const at = f.venue ? venues.find((v) => v.slug === f.venue!.slug || v.name === f.venue!.name) ?? null : null;
              return (
                <li key={f.id} className="sx-person">
                  <AvatarView card={card} size={44} label={`Avatar de @${f.username}`} />
                  <span className="sx-grow"><strong>{f.name}</strong><span className="sx-muted sx-sm">@{f.username}{f.venue ? ` · en ${f.venue.name} hasta ${hhmm(f.venue.expiresAt)}` : ""}</span>{drinkFriends[f.id] !== undefined && <span className="sx-xs">Hoy lleva {drinkFriends[f.id] === 1 ? "1 drink registrado" : `${drinkFriends[f.id]} drinks registrados`}</span>}</span>
                  {f.venue && at && <button className="sx-btn sx-btn-sm sx-btn-gift" onClick={() => setGift({ to: card, venue: { id: at.id, name: at.name } })} aria-label={`Enviar un trago a @${f.username}`}><Wine size={16} aria-hidden="true" /></button>}
                  {confirmRemove === f.id ? (
                    <><button className="sx-btn sx-btn-danger sx-btn-sm" disabled={!!busy} onClick={() => { setConfirmRemove(null); act(`r-${f.id}`, { action: "friend_remove", friendId: f.id }, `Quitaste a @${f.username} de tus amistades.`); }}>Quitar</button><button className="sx-btn sx-btn-ghost sx-btn-sm" onClick={() => setConfirmRemove(null)}>No</button></>
                  ) : <button className="sx-btn sx-btn-ghost sx-btn-sm" onClick={() => setConfirmRemove(f.id)} aria-label={`Quitar a @${f.username}`}><Trash2 size={16} aria-hidden="true" /></button>}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="sx-card sx-stack sx-tight" aria-labelledby="add-t">
        <h2 id="add-t" className="sx-h">Agregar una amistad</h2>
        <form className="sx-row" onSubmit={(e) => { e.preventDefault(); if (handle.trim()) act("req", { action: "friend_request", username: handle.trim().replace(/^@/, "") }, `Solicitud enviada a @${handle.trim().replace(/^@/, "")}.`).then(() => setHandle("")); }}>
          <label className="sx-vh" htmlFor="sx-handle">Usuario</label>
          <input id="sx-handle" className="sx-input sx-grow" value={handle} maxLength={40} onChange={(e) => setHandle(e.target.value)} placeholder="@usuario" autoComplete="off" />
          <button className="sx-btn" type="submit" disabled={!!busy || !handle.trim()}><UserPlus size={16} aria-hidden="true" />Enviar</button>
        </form>
        {overview.incoming.length > 0 && (
          <ul className="sx-list">
            {overview.incoming.map((r) => (
              <li key={r.id} className="sx-person"><AvatarView card={cardOf(r.id, r.username)} size={40} label={`Avatar de @${r.username}`} /><span className="sx-grow"><strong>{r.name}</strong><span className="sx-muted sx-sm">@{r.username} quiere ser tu amistad</span></span>
                <button className="sx-btn sx-btn-sm" disabled={!!busy} onClick={() => act(`fa-${r.id}`, { action: "friend_respond", requestId: r.id, accept: true }, `Ahora sos amistad de @${r.username}.`)}>Aceptar</button>
                <button className="sx-btn sx-btn-ghost sx-btn-sm" disabled={!!busy} onClick={() => act(`fd-${r.id}`, { action: "friend_respond", requestId: r.id, accept: false }, "Solicitud rechazada.")}>No</button></li>
            ))}
          </ul>
        )}
        {overview.outgoing.length > 0 && <p className="sx-muted sx-sm" style={{ margin: 0 }}>Esperando respuesta: {overview.outgoing.map((o) => `@${o.username}`).join(", ")}</p>}
      </section>

      {gift && <GiftSheet to={gift.to} venue={gift.venue} products={products[gift.venue.id] ?? []} available={gifts.available} onClose={() => setGift(null)} />}
      {compose && <StoryComposerSheet userId={me.user_id} venues={venues} products={products} onClose={() => setCompose(false)} />}
    </div>
  );
}
