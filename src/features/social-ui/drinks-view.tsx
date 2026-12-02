"use client";
import { Beer, CupSoda, Droplet, FlaskConical, GlassWater, History, Martini, Pencil, Plus, Trash2, Wine } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { AvatarView } from "@/features/game/components/avatar-view";
import type { AvatarCard } from "@/features/game/types";
import { DRINK_KINDS, DRINK_KIND_LABELS, type DrinkKind, type DrinkLog, type DrinksOverview } from "@/features/social/types";
import { socialApi } from "./api";
import { Note, Sheet } from "./ui";

export const KIND_ICON: Record<DrinkKind, ReactNode> = { beer: <Beer size={18} />, wine: <Wine size={18} />, cocktail: <Martini size={18} />, shot: <FlaskConical size={18} />, spirit: <Droplet size={18} />, zero: <GlassWater size={18} />, other: <CupSoda size={18} /> };
const plural = (n: number) => `${n} ${n === 1 ? "drink registrado" : "drinks registrados"}`;
const time = (iso: string) => new Date(iso).toLocaleTimeString("es-CR", { hour: "numeric", minute: "2-digit" });
const dayLabel = (d: string, today: string) => {
  if (d === today) return "Hoy";
  const [y, m, dd] = d.split("-").map(Number);
  return new Date(y, m - 1, dd).toLocaleDateString("es-CR", { weekday: "long", day: "numeric", month: "short" });
};
const pad = (n: number) => String(n).padStart(2, "0");
const localNow = () => { const d = new Date(); return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` }; };

type Venue = { id: string; name: string };
type OutingRef = { id: string; title: string };

export function DrinksView({ data, me, venues, outings }: { data: DrinksOverview; me: AvatarCard; venues: Venue[]; outings: OutingRef[] }) {
  const router = useRouter();
  const [edit, setEdit] = useState<DrinkLog | "new" | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [share, setShare] = useState(data.share);
  const t = data.today;
  const todayLogs = data.logs.filter((l) => l.day === data.day);
  const history = useMemo(() => {
    const m = new Map<string, DrinkLog[]>();
    for (const l of data.logs) if (l.day !== data.day) m.set(l.day, [...(m.get(l.day) ?? []), l]);
    return [...m.entries()].map(([day, logs]) => ({ day, logs, total: logs.filter((l) => !l.excluded).reduce((a, l) => a + l.qty, 0) }));
  }, [data.logs, data.day]);
  const act = async (body: Record<string, unknown>, ok: string) => {
    setBusy(true); setMsg(null);
    const r = await socialApi(body);
    setBusy(false);
    if (!r.ok) { setMsg({ tone: "danger", text: r.message }); return false; }
    setMsg({ tone: "ok", text: ok });
    router.refresh();
    return true;
  };
  const Row = ({ l }: { l: DrinkLog }) => (
    <li className="sx-person" style={l.excluded ? { opacity: 0.6 } : undefined}>
      <span aria-hidden="true">{KIND_ICON[l.kind]}</span>
      <span className="sx-grow">
        <strong style={l.excluded ? { textDecoration: "line-through" } : undefined}>{l.qty} × {l.name || DRINK_KIND_LABELS[l.kind]}</strong>
        <span className="sx-muted sx-xs">{DRINK_KIND_LABELS[l.kind]} · {time(l.logged_at)}{l.venue_name ? ` · ${l.venue_name}` : ""}{l.note ? ` · “${l.note}”` : ""}</span>
        <span className="sx-row sx-wrap" style={{ marginTop: 4 }}>
          <span className={`sx-pill ${l.source === "order" ? "sx-pill-ok" : "sx-pill-accent"}`}>{l.source === "order" ? "Pedido ONZA" : "Agregado por mí"}</span>
          {l.excluded && <span className="sx-pill">No lo tomé yo</span>}
        </span>
      </span>
      {l.source === "manual" ? (
        <><button className="sx-btn sx-btn-ghost sx-btn-sm" onClick={() => setEdit(l)} aria-label={`Editar ${l.name || DRINK_KIND_LABELS[l.kind]}`}><Pencil size={14} aria-hidden="true" /></button>
          <button className="sx-btn sx-btn-danger sx-btn-sm" disabled={busy} onClick={() => act({ action: "drinks_delete", logId: l.id }, "Registro eliminado.")} aria-label={`Eliminar ${l.name || DRINK_KIND_LABELS[l.kind]}`}><Trash2 size={14} aria-hidden="true" /></button></>
      ) : (
        <button className="sx-btn sx-btn-ghost sx-btn-sm" disabled={busy} aria-pressed={l.excluded} onClick={() => act({ action: "drinks_exclude", itemId: l.id, excluded: !l.excluded }, l.excluded ? "Vuelve a contar." : "Ya no cuenta en tu contador. El pedido no cambia.")}>{l.excluded ? "Volver a contar" : "No lo tomé yo"}</button>
      )}
    </li>
  );
  return (
    <div className="sx-stack">
      <section className="sx-hero sx-hero-row" aria-label="Mi noche">
        <AvatarView card={me} size={88} label="Tu avatar" />
        <div className="sx-grow sx-stack sx-tight">
          <span className="sx-muted sx-xs" style={{ textTransform: "uppercase", letterSpacing: ".1em", fontWeight: 700 }}>Mi noche</span>
          <span><strong style={{ fontSize: 44, lineHeight: 1 }}>{t.total}</strong> <span style={{ fontWeight: 650 }}>{t.total === 1 ? "drink" : "drinks"}</span></span>
          <span className="sx-sm">{t.order} por pedidos ONZA · {t.manual} agregados por mí</span>
          <span className="sx-muted sx-xs">{t.alcohol} con alcohol · {t.zero} sin alcohol{t.other ? ` · ${t.other} otras` : ""}{t.venues.length ? ` · ${t.venues.join(", ")}` : ""}</span>
        </div>
      </section>
      <p className="sx-muted sx-xs" style={{ margin: 0 }}>Son bebidas <strong>registradas</strong>: un pedido no confirma que se haya tomado y lo manual lo anotás vos. No es una medición de consumo, no da puntos y no entra en ningún ranking.</p>
      {msg && <Note tone={msg.tone}>{msg.text}</Note>}
      <button className="sx-btn sx-btn-lg sx-btn-gift" onClick={() => setEdit("new")}><Plus size={18} aria-hidden="true" />Agregar drink</button>
      <label className="sx-check sx-card"><input type="checkbox" checked={share} disabled={busy} onChange={async (e) => { const next = e.target.checked; setShare(next); if (!(await act({ action: "drinks_share", share: next }, next ? "Tus amistades ven tu total de hoy." : "Tu contador es privado."))) setShare(!next); }} />
        <span><strong>Mostrar mi total de hoy a mis amistades</strong><span className="sx-muted sx-sm sx-block">Solo el número del día, nunca los registros. Apagado por defecto.</span></span></label>
      <section className="sx-stack sx-tight" aria-labelledby="today-t">
        <h2 id="today-t" className="sx-h">Registros de hoy</h2>
        {todayLogs.length === 0 ? <p className="sx-empty">Todavía no registraste drinks hoy. Se suman solos con tus pedidos entregados en ONZA, o agregalos vos aunque hayas pagado afuera.</p> : <ul className="sx-list">{todayLogs.map((l) => <Row key={l.id} l={l} />)}</ul>}
      </section>
      <section className="sx-stack sx-tight" aria-labelledby="hist-t">
        <h2 id="hist-t" className="sx-h sx-row"><History size={18} aria-hidden="true" />Mi historial</h2>
        {history.length === 0 ? <p className="sx-empty">Tu historial aparece acá por fecha.</p> : history.map((d) => (
          <section key={d.day} className="sx-stack sx-tight" aria-label={dayLabel(d.day, data.day)}>
            <div className="sx-row"><strong className="sx-grow" style={{ textTransform: "capitalize" }}>{dayLabel(d.day, data.day)}</strong><span className="sx-pill sx-pill-accent">{plural(d.total)}</span></div>
            <ul className="sx-list">{d.logs.map((l) => <Row key={l.id} l={l} />)}</ul>
          </section>
        ))}
      </section>
      {edit && <DrinkSheet log={edit === "new" ? null : edit} logs={data.logs} venues={venues} outings={outings} onClose={() => setEdit(null)} onSaved={(text) => { setMsg({ tone: "ok", text }); setEdit(null); router.refresh(); }} />}
    </div>
  );
}

function DrinkSheet({ log, logs, venues, outings, onClose, onSaved }: { log: DrinkLog | null; logs: DrinkLog[]; venues: Venue[]; outings: OutingRef[]; onClose: () => void; onSaved: (text: string) => void }) {
  const now = localNow();
  const at = log ? new Date(log.logged_at) : null;
  const [kind, setKind] = useState<DrinkKind>(log?.kind ?? "beer");
  const [qty, setQty] = useState(String(log?.qty ?? 1));
  const [name, setName] = useState(log?.name ?? "");
  const [venueId, setVenueId] = useState(log?.venue_id ?? "");
  const [outingId, setOutingId] = useState(log?.outing_id ?? "");
  const [date, setDate] = useState(at ? `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}` : now.date);
  const [hm, setHm] = useState(at ? `${pad(at.getHours())}:${pad(at.getMinutes())}` : now.time);
  const [note, setNote] = useState(log?.note ?? "");
  const [error, setError] = useState("");
  const [dup, setDup] = useState(false);
  const [busy, setBusy] = useState(false);
  const n = Number(qty);
  const save = async (skipDup = false) => {
    if (!Number.isInteger(n) || n < 1) return setError("Poné una cantidad entera de 1 o más.");
    if (n > 9999) return setError("El máximo por registro es 9999. Podés crear más registros.");
    const when = new Date(`${date}T${hm}`);
    if (Number.isNaN(when.getTime())) return setError("Elegí una fecha y una hora válidas.");
    if (when.getTime() > Date.now() + 5 * 60000) return setError("No se pueden registrar drinks en el futuro.");
    if (!log && !skipDup && logs.some((l) => l.source === "order" && !l.excluded && l.kind === kind && (!venueId || !l.venue_id || l.venue_id === venueId) && new Date(l.logged_at).toDateString() === when.toDateString())) { setError(""); return setDup(true); }
    setBusy(true); setError("");
    const input = { kind, qty: n, name, note, venueId: venueId || null, outingId: outingId || null, loggedAt: when.toISOString() };
    const r = await socialApi(log ? { action: "drinks_edit", logId: log.id, input } : { action: "drinks_add", input });
    setBusy(false);
    if (!r.ok) return setError(r.message);
    onSaved(log ? "Registro actualizado." : `${plural(n)} agregado${n === 1 ? "" : "s"}.`);
  };
  return (
    <Sheet open onClose={onClose} title={log ? "Editar drink" : "Agregar drink"}>
      <form className="sx-stack" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
        <p className="sx-muted sx-sm" style={{ margin: 0 }}>Sin pago ni comprobante: sirve para lo que tomaste en la barra, en efectivo, invitado, en otro lugar o antes de usar ONZA.</p>
        <fieldset className="sx-field" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="sx-sm" style={{ fontWeight: 650, marginBottom: 6 }}>Tipo de bebida</legend>
          <div className="sx-row sx-wrap">{DRINK_KINDS.map((k) => <button type="button" key={k} className="sx-chip" aria-pressed={kind === k} onClick={() => setKind(k)}><span aria-hidden="true">{KIND_ICON[k]}</span>{DRINK_KIND_LABELS[k]}</button>)}</div>
        </fieldset>
        <label className="sx-field"><span>Cantidad</span><input className="sx-input" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/[^\d]/g, ""))} /></label>
        <label className="sx-field"><span>Nombre (opcional)</span><input className="sx-input" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej: Gin tonic" /></label>
        <label className="sx-field"><span>Local (opcional)</span><select className="sx-input" value={venueId} onChange={(e) => setVenueId(e.target.value)}><option value="">Otro lugar o sin local</option>{venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
        <div className="sx-grid3" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <label className="sx-field"><span>Fecha</span><input className="sx-input" type="date" max={now.date} value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label className="sx-field"><span>Hora</span><input className="sx-input" type="time" value={hm} onChange={(e) => setHm(e.target.value)} /></label>
        </div>
        {outings.length > 0 && <label className="sx-field"><span>Salida (opcional)</span><select className="sx-input" value={outingId} onChange={(e) => setOutingId(e.target.value)}><option value="">Ninguna</option>{outings.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}</select></label>}
        <label className="sx-field"><span>Nota (opcional)</span><input className="sx-input" maxLength={80} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej: me lo invitó un amigo" /></label>
        {dup && (
          <Note tone="warn"><strong>¿Es el mismo pedido?</strong> Ese día ya tenés un {DRINK_KIND_LABELS[kind].toLowerCase()} registrado por un pedido ONZA.
            <span className="sx-row sx-wrap" style={{ marginTop: 8 }}><button type="button" className="sx-btn sx-btn-ghost sx-btn-sm" onClick={() => onSaved("Ya estaba contado: no se sumó otra vez.")}>Sí, ya está contado</button><button type="button" className="sx-btn sx-btn-sm" onClick={() => save(true)}>No, es otra bebida</button></span></Note>
        )}
        {error && <Note tone="danger">{error}</Note>}
        <button className="sx-btn sx-btn-lg" type="submit" disabled={busy}>{log ? "Guardar cambios" : "Guardar registro"}</button>
      </form>
    </Sheet>
  );
}
