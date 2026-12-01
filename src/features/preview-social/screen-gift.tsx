"use client";
import { Ban, Check, Gift as GiftIcon, Loader2, ShieldCheck, ShieldX, UserCheck, UserPlus, Wine, X, Sparkles, Crown, Compass, Users, CalendarDays, Camera, Shield, Star, MapPin } from "lucide-react"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { dateStr, totalsFor } from "./drinks";
import { Avatar } from "./avatar"
import { useApp } from "./app-context"
import { ACHIEVEMENTS, bar, barMenu, person, product, soldOut, type Achievement } from "./data"
import { giftCheck, levelFor, mutualFriends, stageOf, STAGES, EARN, type Gift } from "./store"
import { Chip, Empty, PersonAvatar, ScreenHeader, Seg, Sheet, money } from "./ui"
import { DrinkTile } from "./screen-home"

const first = (id: string) => person(id).name.split(" ")[0];
export const ACH_ICON: Record<Achievement["icon"], ReactNode> = { pin: <MapPin size={18} />, compass: <Compass size={18} />, gift: <GiftIcon size={18} />, crown: <Crown size={18} />, users: <Users size={18} />, calendar: <CalendarDays size={18} />, camera: <Camera size={18} />, shield: <Shield size={18} />, star: <Star size={18} /> };

export function PersonSheet({ id, barId, onClose }: { id: string; barId?: string; onClose: () => void }) {
  const { state, dispatch, open, close, go, toast } = useApp();
  const p = person(id);
  const u = state.users[id];
  const me = state.users[state.me];
  const isMe = id === state.me;
  const lvl = levelFor(u);
  const gBar = barId ?? u.checkIn?.barId;
  const friend = me.friends.includes(id);
  const sent = state.requests.some((r) => r.status === "pending" && r.from === state.me && r.to === id);
  const incoming = state.requests.find((r) => r.status === "pending" && r.to === state.me && r.from === id);
  const mutual = mutualFriends(state, state.me, id);
  const blocked = me.blocked.includes(id);
  const earned = ACHIEVEMENTS.filter((a) => u.achievements.includes(a.id)).slice(0, 4);
  const canGift = !isMe && !!gBar && u.checkIn?.barId === gBar && u.visible && !blocked;
  return (
    <Sheet open onClose={onClose} title={p.name} label="Perfil rápido" tall>
      <div className="sp-person-card">
        <div className="sp-person-stage"><Avatar cfg={u.avatar} size={190} stage={stageOf(lvl)} label={`Avatar animado de ${p.name}`} className="sp-live" /></div>
        <h3 className="sp-h1">{p.name}{isMe && <span className="sp-muted sp-sm"> (vos)</span>}</h3>
        <p className="sp-muted">@{p.handle}</p>
        <div className="sp-row sp-wrap sp-center"><span className="sp-pill sp-pill-violet">Nivel {lvl}</span><span className="sp-pill">{STAGES[stageOf(lvl)].name}</span>{u.checkIn && u.visible && <span className="sp-pill sp-pill-ok">En {bar(u.checkIn.barId).name}</span>}</div>
        {u.status && <p className="sp-quote">“{u.status}”</p>}
        <p className="sp-sm">{p.bio}</p>
        {!isMe && u.shareCounter && (friend || false) && <p className="sp-pill sp-pill-violet">Hoy lleva {totalsFor(state, id, { date: dateStr() }).total} drinks registrados</p>}
        {!isMe && <p className="sp-sm sp-muted">{mutual.length} {mutual.length === 1 ? "amigo en común" : "amigos en común"}{mutual.length ? `: ${mutual.slice(0, 3).map(first).join(", ")}` : ""}</p>}
        <div className="sp-ach-row" aria-label="Logros visibles">
          {earned.length === 0 ? <span className="sp-muted sp-sm">Sin logros visibles todavía</span> : earned.map((a) => <span key={a.id} className="sp-ach" title={a.desc}><span aria-hidden="true">{ACH_ICON[a.icon]}</span>{a.name}</span>)}
        </div>
      </div>
      {!isMe && (
        <div className="sp-stack">
          <button className="sp-btn sp-btn-lg sp-btn-gift" disabled={!canGift} onClick={() => { close(); open({ k: "gift", to: id, barId: gBar! }); }}><Wine size={18} aria-hidden="true" />Enviar un trago</button>
          {!canGift && <p className="sp-muted sp-xs">{blocked ? "Desbloqueá a esta persona para enviarle un trago." : "Solo podés enviar tragos a personas que comparten su presencia en un bar."}</p>}
          <div className="sp-two">
            {friend ? <span className="sp-btn sp-btn-ghost" role="status"><UserCheck size={16} aria-hidden="true" />Amigos</span>
              : incoming ? <button className="sp-btn" onClick={() => { dispatch({ t: "respondRequest", id: incoming.id, accept: true }); toast(`Ahora sos amigo de ${first(id)}`); }}><UserPlus size={16} aria-hidden="true" />Aceptar solicitud</button>
              : <button className="sp-btn sp-btn-ghost" disabled={sent || blocked} onClick={() => { dispatch({ t: "friendRequest", to: id }); toast(`Solicitud enviada a ${first(id)}`); }}><UserPlus size={16} aria-hidden="true" />{sent ? "Solicitud enviada" : "Agregar amigo"}</button>}
            <button className="sp-btn sp-btn-ghost" onClick={() => { close(); go("user", id); }}>Ver perfil</button>
          </div>
          <button className="sp-btn sp-btn-ghost sp-btn-danger" onClick={() => { dispatch({ t: blocked ? "unblock" : "block", id }); toast(blocked ? `${first(id)} desbloqueado` : `${first(id)} bloqueado: ya no puede verte ni enviarte nada`, "info"); if (!blocked) onClose(); }}><Ban size={16} aria-hidden="true" />{blocked ? "Desbloquear" : "Bloquear"}</button>
        </div>
      )}
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
type Step = 0 | 1 | 2 | 3;
export function GiftFlow({ to, barId, onClose }: { to: string; barId: string; onClose: () => void }) {
  const { state, dispatch, close, open, toast } = useApp();
  const b = bar(barId);
  const target = person(to);
  const menu = barMenu(barId).filter((m) => m.drink !== false);
  const [step, setStep] = useState<Step>(0);
  const [pid, setPid] = useState("");
  const [msg, setMsg] = useState("");
  const [checks, setChecks] = useState(0);
  const [paying, setPaying] = useState(false);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(window.clearTimeout), []);
  const p = product(pid);
  const verdict = p ? giftCheck(state, { to, barId, productId: p.id }) : null;

  const startChecks = () => {
    setStep(1);
    setChecks(0);
    [1, 2, 3, 4].forEach((n) => timers.current.push(window.setTimeout(() => setChecks(n), 450 * n)));
  };
  const pay = () => {
    setPaying(true);
    timers.current.push(window.setTimeout(() => {
      dispatch({ t: "sendGift", to, barId, productId: pid, message: msg });
      setPaying(false);
      setStep(3);
    }, 1300));
  };
  const sentGift = state.gifts.find((g) => g.from === state.me && g.to === to && g.productId === pid && g.barId === barId && g.status === "pending");
  const labels = ["Elegí la bebida", "Verificaciones", "Pago simulado", "¡Enviado!"];
  const rows = p ? [
    { ok: !p.alcohol || (person(state.me).ageVerified && target.ageVerified), text: p.alcohol ? "Mayoría de edad verificada (vos y " + first(to) + ")" : "Bebida sin alcohol: no requiere verificación de edad" },
    { ok: !soldOut(barId, p.id), text: "Disponible en la barra de " + b.name },
    { ok: state.users[to].visible && state.users[to].checkIn?.barId === barId, text: first(to) + " comparte su presencia en este bar" },
    { ok: true, text: first(to) + " tendrá que aceptar el regalo (voluntario)" },
  ] : [];
  const allOk = verdict?.ok === true && checks >= 4;
  const failing = rows.findIndex((r) => !r.ok);

  return (
    <Sheet open onClose={onClose} title="Enviar un trago" label={`Enviar un trago a ${first(to)}`} tall>
      <ol className="sp-steps" aria-label="Pasos">{labels.map((l, i) => <li key={l} data-on={i === step} data-done={i < step} aria-current={i === step ? "step" : undefined}><span>{i < step ? <Check size={12} aria-hidden="true" /> : i + 1}</span>{l}</li>)}</ol>

      {step === 0 && (
        <div className="sp-stack">
          <div className="sp-row sp-card sp-pad"><PersonAvatar id={to} size={48} /><div className="sp-grow"><strong>{target.name}</strong><p className="sp-muted sp-sm">Presente en {b.name} · aparece por decisión propia</p></div></div>
          <ul className="sp-list">
            {menu.map((m) => {
              const check = giftCheck(state, { to, barId, productId: m.id });
              return (
                <li key={m.id}>
                  <button className="sp-card sp-product sp-product-b" disabled={!check.ok} data-on={pid === m.id} aria-pressed={pid === m.id} onClick={() => setPid(m.id)}>
                    <DrinkTile id={m.id} size={60} />
                    <span className="sp-grow"><strong>{m.name}</strong><span className="sp-muted sp-sm block">{m.desc}</span>
                      <span className="sp-row sp-wrap"><strong>{money(m.price)}</strong>{!check.ok && <span className="sp-pill sp-pill-warn">{soldOut(barId, m.id) ? "Agotado" : m.alcohol ? "Requiere edad verificada" : "No disponible"}</span>}</span></span>
                    {pid === m.id && <Check size={20} aria-hidden="true" />}
                  </button>
                </li>
              );
            })}
          </ul>
          {!giftCheck(state, { to, barId, productId: menu.find((m) => m.alcohol)?.id ?? menu[0].id }).ok && !target.ageVerified && <p className="sp-note sp-sm"><ShieldX size={16} aria-hidden="true" /> {first(to)} no tiene la edad verificada: solo podés enviar bebidas sin alcohol.</p>}
          <button className="sp-btn sp-btn-lg" disabled={!p || !verdict?.ok} onClick={startChecks}>Continuar</button>
        </div>
      )}

      {step === 1 && p && (
        <div className="sp-stack">
          <div className="sp-card sp-pad sp-row"><DrinkTile id={p.id} size={64} /><div className="sp-grow"><strong>{p.name}</strong><p className="sp-muted sp-sm">Para {target.name}</p></div><strong>{money(p.price)}</strong></div>
          <div className="sp-field"><label htmlFor="sp-gm">Dedicatoria (opcional)</label><textarea id="sp-gm" className="sp-input" rows={2} maxLength={100} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Ej: ¡Por tu ascenso!" /><span className="sp-xs sp-muted">{msg.length}/100</span></div>
          <ul className="sp-checks" aria-live="polite">
            {rows.map((r, i) => (
              <li key={i} data-s={checks > i ? (r.ok ? "ok" : "bad") : "wait"}>
                <span className="sp-chk">{checks > i ? (r.ok ? <ShieldCheck size={18} aria-hidden="true" /> : <ShieldX size={18} aria-hidden="true" />) : <Loader2 size={18} className="sp-spin-i" aria-hidden="true" />}</span>{r.text}
              </li>
            ))}
          </ul>
          {checks >= 4 && !verdict?.ok && <p className="sp-err" role="alert">{verdict && !verdict.ok ? verdict.reason : rows[failing]?.text}</p>}
          <div className="sp-two"><button className="sp-btn sp-btn-ghost" onClick={() => setStep(0)}>Cambiar bebida</button><button className="sp-btn" disabled={!allOk} onClick={() => setStep(2)}>Ir a pagar</button></div>
        </div>
      )}

      {step === 2 && p && (
        <div className="sp-stack">
          <p className="sp-banner"><Sparkles size={16} aria-hidden="true" /> Pago simulado. No se cobra nada ni se envía ningún pedido real.</p>
          <dl className="sp-sum"><div><dt>{p.name}</dt><dd>{money(p.price)}</dd></div><div><dt>Para</dt><dd>{target.name}</dd></div><div><dt>Retira en</dt><dd>{b.name}</dd></div><div className="sp-sum-t"><dt>Total (simulado)</dt><dd>{money(p.price)}</dd></div></dl>
          <div className="sp-card sp-pad sp-row"><span className="sp-pay-mark" aria-hidden="true">S</span><div className="sp-grow"><strong>Sandbox ONZA</strong><p className="sp-muted sp-sm">Método de pago de demostración · sin datos de tarjeta</p></div></div>
          <p className="sp-muted sp-xs">Al pagar, {first(to)} recibe una notificación y decide si acepta. Si rechaza, se simula un reembolso.</p>
          <button className="sp-btn sp-btn-lg" onClick={pay} disabled={paying}>{paying ? <><Loader2 size={18} className="sp-spin-i" aria-hidden="true" />Procesando pago simulado…</> : `Pagar ${money(p.price)} (simulado)`}</button>
        </div>
      )}

      {step === 3 && p && (
        <div className="sp-stack sp-center-t" role="status">
          <div className="sp-giftbox" aria-hidden="true"><span className="sp-giftbox-lid" /><span className="sp-giftbox-body" /><i /><i /><i /><i /><i /><i /></div>
          <h3 className="sp-h1">¡Trago enviado!</h3>
          <p className="sp-muted">{first(to)} recibirá una notificación. Si acepta, le damos un código para retirar <strong>{p.name}</strong> en {b.name}.</p>
          <div className="sp-row sp-wrap sp-center"><Chip kind="coins" value={`+${Math.floor(p.price / 250)}`} /><Chip kind="xp" value={`+${EARN.gift} XP`} /></div>
          <div className="sp-notif-preview" aria-label={`Así se ve la notificación de ${first(to)}`}>
            <span className="sp-muted sp-xs">Así la ve {first(to)}</span>
            <div className="sp-pushcard"><span className="sp-notif-ic"><GiftIcon size={18} aria-hidden="true" /></span><div><strong>Recibiste un trago</strong><p className="sp-sm">{first(state.me)} te envió {p.name} en {b.name}.</p></div></div>
          </div>
          <button className="sp-btn sp-btn-lg" onClick={() => { const id = sentGift?.id; dispatch({ t: "switch", id: to }); toast(`Ahora estás viendo como ${first(to)}`, "info"); if (id) open({ k: "giftView", id }); }}>Ver como {first(to)} y responder</button>
          <button className="sp-btn sp-btn-ghost" onClick={() => { close(); }}>Listo</button>
        </div>
      )}
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
const STATUS: Record<Gift["status"], string> = { pending: "Pendiente de respuesta", accepted: "Aceptado", declined: "Rechazado", delivered: "Entregado" };
export function GiftView({ id, onClose }: { id: string; onClose: () => void }) {
  const { state, dispatch, toast, close } = useApp();
  const g = state.gifts.find((x) => x.id === id);
  const [scanning, setScanning] = useState(false);
  if (!g) return <Sheet open onClose={onClose} title="Regalo"><Empty icon={<GiftIcon size={26} />} title="No encontramos este regalo" text="Pudo haber sido cancelado." /></Sheet>;
  const p = product(g.productId)!;
  const b = bar(g.barId);
  const mineToAnswer = g.to === state.me && g.status === "pending";
  const recipient = g.to === state.me;
  const atBar = state.users[state.me].checkIn?.barId === g.barId;
  return (
    <Sheet open onClose={onClose} title="Regalo" label={recipient ? `Un trago de ${first(g.from)}` : `Tu trago para ${first(g.to)}`} tall>
      <div className="sp-stack">
        <div className="sp-giftcard" data-st={g.status}>
          <div className="sp-giftcard-p"><PersonAvatar id={g.from} size={44} /><span aria-hidden="true">→</span><PersonAvatar id={g.to} size={44} /></div>
          <DrinkTile id={p.id} size={96} />
          <h3 className="sp-h1">{p.name}</h3>
          <p className="sp-muted">{b.name} · {money(g.price)}</p>
          {g.message && <p className="sp-quote">“{g.message}”</p>}
          <span className="sp-pill" data-st={g.status}>{STATUS[g.status]}</span>
        </div>
        {!recipient && state.me !== g.from && <p className="sp-note sp-sm">Este regalo no es tuyo. Cambiá de usuario para verlo.</p>}
        {mineToAnswer && (
          <>
            <p className="sp-sm">Es un regalo voluntario: podés aceptarlo o rechazarlo. Si lo rechazás, {first(g.from)} recibe un reembolso simulado.</p>
            <div className="sp-two">
              <button className="sp-btn sp-btn-ghost" onClick={() => { dispatch({ t: "respondGift", id: g.id, accept: false }); toast("Rechazaste el regalo", "info"); }}><X size={16} aria-hidden="true" />Rechazar</button>
              <button className="sp-btn" onClick={() => { dispatch({ t: "respondGift", id: g.id, accept: true }); toast("¡Aceptaste el trago!"); }}><Check size={16} aria-hidden="true" />Aceptar</button>
            </div>
          </>
        )}
        {recipient && g.status === "accepted" && (
          <div className="sp-code" data-live={atBar}>
            <p className="sp-muted sp-sm">Código de entrega</p>
            <p className="sp-code-v" aria-label={`Código ${g.code.split("").join(" ")}`}>{g.code}</p>
            {atBar ? (
              <>
                <p className="sp-sm">Mostralo en la barra de {b.name}. Vale solo para esta bebida y una vez.</p>
                <button className="sp-btn sp-btn-lg" disabled={scanning} onClick={() => { setScanning(true); window.setTimeout(() => { dispatch({ t: "deliverGift", id: g.id }); setScanning(false); toast("Entrega confirmada en barra"); }, 900); }}>{scanning ? <><Loader2 size={18} className="sp-spin-i" aria-hidden="true" />Escaneando…</> : "Simular escaneo en barra"}</button>
              </>
            ) : (
              <>
                <p className="sp-sm">El código se activa cuando hagas check-in en {b.name}.</p>
                <button className="sp-btn sp-btn-lg" onClick={() => { dispatch({ t: "checkIn", barId: g.barId }); toast("Check-in hecho: código activo"); }}><MapPin size={16} aria-hidden="true" />Hacer check-in en {b.name}</button>
              </>
            )}
          </div>
        )}
        {g.status === "delivered" && <p className="sp-banner sp-banner-ok"><Check size={16} aria-hidden="true" /> Entregado en {b.name}. ¡Que lo disfruten con moderación!</p>}
        {g.status === "declined" && <p className="sp-note sp-sm">El regalo fue rechazado. Se simuló el reembolso de {money(g.price)} para {first(g.from)}.</p>}
        {!recipient && g.status === "pending" && <p className="sp-note sp-sm">Esperando que {first(g.to)} acepte. Podés ver su respuesta cambiando de usuario.</p>}
        <button className="sp-btn sp-btn-ghost" onClick={() => close()}>Cerrar</button>
      </div>
    </Sheet>
  );
}

export function GiftsScreen() {
  const { state, pop, open } = useApp();
  const [tab, setTab] = useState<"in" | "out">("in");
  const list = state.gifts.filter((g) => (tab === "in" ? g.to === state.me : g.from === state.me));
  return (
    <div className="sp-screen">
      <ScreenHeader title="Tragos" sub="Regalos recibidos y enviados" onBack={pop} />
      <div className="sp-pad-x"><Seg<"in" | "out"> label="Tragos" value={tab} onChange={setTab} items={[{ id: "in", label: "Recibidos" }, { id: "out", label: "Enviados" }]} /></div>
      {list.length === 0 ? <Empty icon={<GiftIcon size={28} />} title={tab === "in" ? "Todavía no recibiste tragos" : "Todavía no enviaste tragos"} text={tab === "in" ? "Cuando alguien te invite, lo vas a ver acá." : "Entrá al perfil de alguien presente en un bar y tocá «Enviar un trago»."} /> : (
        <ul className="sp-list sp-pad-x">{list.map((g) => (
          <li key={g.id}><button className="sp-card sp-product" onClick={() => open({ k: "giftView", id: g.id })}><DrinkTile id={g.productId} size={56} /><span className="sp-grow"><strong>{product(g.productId)?.name}</strong><span className="sp-muted sp-sm block">{tab === "in" ? `De ${first(g.from)}` : `Para ${first(g.to)}`} · {bar(g.barId).name}</span><span className="sp-muted sp-xs">{g.ago}</span></span><span className="sp-pill" data-st={g.status}>{STATUS[g.status]}</span></button></li>
        ))}</ul>
      )}
    </div>
  );
}
