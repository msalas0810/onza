"use client";
import { CalendarDays, Check, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AvatarView } from "@/features/game/components/avatar-view";
import type { AvatarCard } from "@/features/game/types";
import type { Outing } from "@/features/social/types";
import { socialApi } from "./api";
import { Note, Sheet } from "./ui";

const STATUS = { going: "Va", maybe: "Tal vez", invited: "Pendiente", declined: "No va" } as const;
const when = (iso: string) => new Date(iso).toLocaleString("es-CR", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export function OutingsView({ outings, friends, venues }: { outings: Outing[]; friends: AvatarCard[]; venues: { id: string; name: string }[] }) {
  const router = useRouter();
  const [create, setCreate] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const act = async (body: Record<string, unknown>, ok: string) => {
    setBusy(true); setMsg(null);
    const r = await socialApi(body);
    setBusy(false);
    if (!r.ok) return setMsg({ tone: "danger", text: r.message });
    setMsg({ tone: "ok", text: ok });
    router.refresh();
  };
  return (
    <div className="sx-stack">
      <button className="sx-btn sx-btn-lg" onClick={() => setCreate(true)} disabled={friends.length === 0}><Plus size={18} aria-hidden="true" />Nueva salida</button>
      {friends.length === 0 && <p className="sx-muted sx-sm" style={{ margin: 0 }}>Para organizar una salida primero agregá amistades.</p>}
      {msg && <Note tone={msg.tone}>{msg.text}</Note>}
      {outings.length === 0 ? <p className="sx-empty">No tenés salidas. Creá una, proponé locales e invitá a tus amistades.</p> : outings.map((o) => {
        const going = o.members.filter((m) => m.status === "going").length;
        const lead = [...o.venues].sort((a, b) => b.votes - a.votes)[0];
        return (
          <article key={o.id} className="sx-card sx-stack sx-tight" aria-label={o.title}>
            <div className="sx-row"><CalendarDays size={18} aria-hidden="true" /><strong className="sx-grow" style={{ fontSize: 17 }}>{o.title}</strong><span className="sx-pill">{when(o.starts_at)}</span></div>
            <span className="sx-muted sx-sm">Organiza @{o.host.username} · {o.members.length} invitados, {going} confirmados</span>
            {o.note && <p style={{ margin: 0 }}>{o.note}</p>}
            <div className="sx-row sx-wrap" role="group" aria-label="Tu respuesta">
              {(["going", "maybe", "declined"] as const).map((s) => <button key={s} className="sx-chip" aria-pressed={o.my_status === s} disabled={busy} onClick={() => act({ action: "outing_rsvp", outingId: o.id, status: s }, s === "going" ? "Confirmaste tu asistencia." : s === "maybe" ? "Marcaste «tal vez»." : "Avisaste que no vas.")}>{{ going: "Voy", maybe: "Tal vez", declined: "No voy" }[s]}</button>)}
            </div>
            <strong className="sx-sm">Votá el local</strong>
            <ul className="sx-list">
              {o.venues.map((v) => (
                <li key={v.id}><button className="sx-person" style={{ width: "100%", cursor: "pointer", color: "inherit", font: "inherit", textAlign: "left" }} aria-pressed={o.my_vote === v.id} disabled={busy} onClick={() => act({ action: "outing_vote", outingId: o.id, venueId: v.id }, `Votaste por ${v.name}.`)}>
                  <span className="sx-grow"><strong>{v.name}</strong><span className="sx-muted sx-xs">{v.votes} {v.votes === 1 ? "voto" : "votos"}{lead?.id === v.id && v.votes > 0 ? " · va ganando" : ""}</span></span>{o.my_vote === v.id && <span className="sx-pill sx-pill-accent"><Check size={12} aria-hidden="true" />Tu voto</span>}
                </button></li>
              ))}
            </ul>
            <strong className="sx-sm">Quién va y drinks de la salida</strong>
            <ul className="sx-list">
              {o.members.map((m) => (
                <li key={m.user.user_id} className="sx-person"><AvatarView card={m.user} size={36} label={`Avatar de @${m.user.username}`} />
                  <span className="sx-grow"><strong>@{m.user.username}</strong><span className="sx-muted sx-xs">{m.drinks === null ? "Contador privado" : `${m.drinks} ${m.drinks === 1 ? "drink registrado" : "drinks registrados"} en la salida`}</span></span>
                  <span className={`sx-pill ${m.status === "going" ? "sx-pill-ok" : m.status === "invited" ? "sx-pill-warn" : ""}`}>{STATUS[m.status]}</span></li>
              ))}
            </ul>
          </article>
        );
      })}
      {create && <CreateOuting friends={friends} venues={venues} onClose={() => setCreate(false)} onDone={(text) => { setCreate(false); setMsg({ tone: "ok", text }); router.refresh(); }} />}
    </div>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");
/** Mañana, en fecha local (se calcula al abrir el formulario, no en cada render). */
const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

function CreateOuting({ friends, venues, onClose, onDone }: { friends: AvatarCard[]; venues: { id: string; name: string }[]; onClose: () => void; onDone: (t: string) => void }) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(tomorrow);
  const [hm, setHm] = useState("20:00");
  const [note, setNote] = useState("");
  const [vs, setVs] = useState<string[]>([]);
  const [inv, setInv] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const tog = (arr: string[], v: string, max: number) => (arr.includes(v) ? arr.filter((x) => x !== v) : arr.length < max ? [...arr, v] : arr);
  const save = async () => {
    if (!title.trim()) return setError("Poné un nombre a la salida.");
    if (!vs.length) return setError("Elegí al menos un local (hasta 4).");
    if (!inv.length) return setError("Invitá al menos a una amistad.");
    const startsAt = new Date(`${date}T${hm}`);
    if (Number.isNaN(startsAt.getTime())) return setError("Elegí una fecha y una hora válidas.");
    setBusy(true); setError("");
    const r = await socialApi({ action: "outing_create", title, note, startsAt: startsAt.toISOString(), venueIds: vs, invitees: inv });
    setBusy(false);
    if (!r.ok) return setError(r.message);
    onDone(`«${title.trim()}» creada. Tus amistades ya la ven.`);
  };
  return (
    <Sheet open onClose={onClose} title="Nueva salida">
      <form className="sx-stack" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
        <label className="sx-field"><span>Nombre</span><input className="sx-input" maxLength={50} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Viernes con el grupo" /></label>
        <div className="sx-grid3" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <label className="sx-field"><span>Fecha</span><input className="sx-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label className="sx-field"><span>Hora</span><input className="sx-input" type="time" value={hm} onChange={(e) => setHm(e.target.value)} /></label>
        </div>
        <fieldset className="sx-field" style={{ border: 0, padding: 0, margin: 0 }}><legend className="sx-sm" style={{ fontWeight: 650, marginBottom: 6 }}>Locales candidatos (se vota entre ellos)</legend>
          <div className="sx-row sx-wrap">{venues.map((v) => <button type="button" key={v.id} className="sx-chip" aria-pressed={vs.includes(v.id)} onClick={() => setVs(tog(vs, v.id, 4))}>{v.name}</button>)}</div></fieldset>
        <fieldset className="sx-field" style={{ border: 0, padding: 0, margin: 0 }}><legend className="sx-sm" style={{ fontWeight: 650, marginBottom: 6 }}>Invitar amistades</legend>
          <ul className="sx-list">{friends.map((f) => <li key={f.user_id}><label className="sx-check"><input type="checkbox" checked={inv.includes(f.user_id)} onChange={() => setInv(tog(inv, f.user_id, 20))} /><AvatarView card={f} size={32} label="" /><span>@{f.username}</span></label></li>)}</ul></fieldset>
        <label className="sx-field"><span>Mensaje (opcional)</span><input className="sx-input" maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        {error && <Note tone="danger">{error}</Note>}
        <button className="sx-btn sx-btn-lg" type="submit" disabled={busy}>Crear e invitar</button>
      </form>
    </Sheet>
  );
}
