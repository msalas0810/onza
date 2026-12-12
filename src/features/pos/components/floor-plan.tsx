"use client";
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Undo2 } from "lucide-react";
import { Button, Notice, SelectField, StatusBadge, TextField } from "@/components/ui/primitives";
import { formatCrc } from "@/lib/format";
import { posCommand } from "../client";
import { parseColones } from "../money";
import styles from "./floor-plan.module.css";
import admin from "@/features/platform/components/platform.module.css";

export type FloorShape = "square" | "round" | "rect";
export type FloorSpot = {
  id: string; label: string; area: string; position: number; x: number; y: number; w: number; h: number; shape: FloorShape; seats: number; placed: boolean;
  serverId: string | null; serverName: string | null; minSpendMinor: number; occupied: boolean;
  check: { id: string; number: number; guests: number | null; totalMinor: number; subtotalMinor: number; openedAt: string; minutesOpen: number; shortfallMinor: number } | null;
};
export type Floor = { venueId: string; canEdit: boolean; canAssign: boolean; areas: string[]; servers: { id: string; name: string }[]; spots: FloorSpot[] };

const W = 1000;
const H = 700;
const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), hi);
const SHAPES: [FloorShape, string][] = [["square", "Cuadrada"], ["round", "Redonda"], ["rect", "Rectangular"]];

const PLACE = 120; // tamaño inicial: legible y tocable también en un teléfono
/** Posición inicial de una mesa sin ubicar: la primera celda libre de una rejilla de 140 unidades. */
function freeCell(spots: FloorSpot[], w: number, h: number) {
  for (let y = 20; y <= H - h; y += 140)
    for (let x = 20; x <= W - w; x += 140)
      if (!spots.some((s) => s.placed && x < s.x + s.w && x + w > s.x && y < s.y + s.h && y + h > s.y)) return { x, y };
  return { x: 20, y: 20 };
}

function mins(m: number) {
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

/**
 * Plano de mesas. Vista: ocupación real (cuenta abierta, minutos, mesero, faltante del consumo mínimo) y asignación de mesero para quien cobra.
 * Edición (gerencia): arrastrar con el dedo o el mouse, o con las flechas del teclado (Mayús = salto grande). Nada se guarda hasta «Guardar plano».
 */
export function FloorPlan({ floor, caja }: { floor: Floor; caja: string }) {
  const router = useRouter();
  const [draft, setDraft] = useState<FloorSpot[] | null>(null);
  const [history, setHistory] = useState<FloorSpot[][]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [minText, setMinText] = useState<string | null>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);

  const editing = draft !== null;
  const spots = draft ?? floor.spots;
  const placed = spots.filter((s) => s.placed);
  const selected = spots.find((s) => s.id === selectedId) ?? null;

  const push = () => draft && setHistory((h) => [...h.slice(-49), draft]);
  const change = (id: string, patch: Partial<FloorSpot>, remember = true) => {
    if (!draft) return;
    if (remember) push();
    setDraft(draft.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const scale = () => {
    const r = canvas.current?.getBoundingClientRect();
    return r && r.width > 0 ? { left: r.left, top: r.top, k: W / r.width } : null;
  };
  const down = (e: PointerEvent<HTMLButtonElement>, s: FloorSpot) => {
    setSelectedId(s.id);
    setMinText(null);
    if (!editing) return;
    const m = scale();
    if (!m) return;
    push();
    drag.current = { id: s.id, dx: (e.clientX - m.left) * m.k - s.x, dy: (e.clientY - m.top) * m.k - s.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    const m = scale();
    if (!d || !m || !draft) return;
    const s = draft.find((x) => x.id === d.id);
    if (!s) return;
    const x = clamp(Math.round(((e.clientX - m.left) * m.k - d.dx) / 5) * 5, 0, W - s.w);
    const y = clamp(Math.round(((e.clientY - m.top) * m.k - d.dy) / 5) * 5, 0, H - s.h);
    if (x !== s.x || y !== s.y) setDraft(draft.map((t) => (t.id === d.id ? { ...t, x, y } : t)));
  };
  const up = () => { drag.current = null; };
  const key = (e: KeyboardEvent<HTMLButtonElement>, s: FloorSpot) => {
    if (!editing) return;
    const step = e.shiftKey ? 50 : 10;
    const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
    const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
    if (!dx && !dy) return;
    e.preventDefault();
    change(s.id, { x: clamp(s.x + dx, 0, W - s.w), y: clamp(s.y + dy, 0, H - s.h) });
  };

  const start = () => { setDraft(floor.spots.map((s) => ({ ...s }))); setHistory([]); setMsg(null); };
  const cancel = () => { setDraft(null); setHistory([]); setMinText(null); };
  const undo = () => {
    const prev = history[history.length - 1];
    if (!prev) return;
    setDraft(prev);
    setHistory(history.slice(0, -1));
    setMinText(null);
  };
  const save = async () => {
    if (!draft) return;
    const items = draft.filter((s) => s.placed);
    if (items.length === 0) return setMsg({ tone: "danger", text: "Ubicá al menos una mesa antes de guardar." });
    setBusy(true);
    const r = await posCommand({
      command: "floor_save", venueId: floor.venueId,
      spots: items.map((s) => ({ spotId: s.id, x: s.x, y: s.y, w: s.w, h: s.h, shape: s.shape, seats: s.seats, serverId: s.serverId, minSpendMinor: s.minSpendMinor })),
    });
    setBusy(false);
    if (!r.ok) return setMsg({ tone: "danger", text: r.message });
    setMsg({ tone: "success", text: "Plano guardado." });
    cancel();
    router.refresh();
  };
  const assign = async (s: FloorSpot, serverId: string) => {
    setBusy(true);
    const r = await posCommand({ command: "spot_assign", spotId: s.id, serverId: serverId || null });
    setBusy(false);
    if (!r.ok) return setMsg({ tone: "danger", text: r.message });
    setMsg({ tone: "success", text: serverId ? "Mesero asignado." : "Mesero quitado." });
    router.refresh();
  };

  const unplaced = spots.filter((s) => !s.placed);
  const tone = (s: FloorSpot) => (s.occupied ? styles.busy : styles.free);

  return (
    <div className={admin.stack}>
      <h2>Plano de mesas</h2>
      <p className={admin.muted}>
        {editing
          ? "Arrastrá cada mesa o usá las flechas del teclado. Los cambios no se guardan hasta que toques «Guardar plano»; «Cancelar» los descarta."
          : "Ocupación en vivo según las cuentas abiertas. Tocá una mesa para ver su cuenta."}
      </p>
      {msg && <div aria-live="polite"><Notice tone={msg.tone} title={msg.tone === "success" ? "Listo" : "No se pudo"}>{msg.text}</Notice></div>}
      <div className={styles.tools}>
        {floor.canEdit && !editing && <Button variant="secondary" onClick={start}><Pencil size={18} aria-hidden="true" /> Editar plano</Button>}
        {editing && (
          <>
            <Button loading={busy} onClick={save}>Guardar plano</Button>
            <Button variant="secondary" disabled={history.length === 0 || busy} onClick={undo}><Undo2 size={18} aria-hidden="true" /> Deshacer</Button>
            <Button variant="quiet" disabled={busy} onClick={cancel}>Cancelar</Button>
          </>
        )}
        {!editing && <Button variant="quiet" onClick={() => router.refresh()}>Actualizar</Button>}
      </div>
      <div className={styles.layout}>
        <div className={admin.stack}>
          <div ref={canvas} className={`${styles.canvas} ${editing ? styles.editing : ""}`} role="group" aria-label="Plano del local">
            {placed.map((s) => (
              <button
                key={s.id} type="button"
                className={`${styles.table} ${styles[s.shape]} ${tone(s)}`}
                data-selected={s.id === selectedId} data-edit={editing}
                style={{ left: `${(s.x / W) * 100}%`, top: `${(s.y / H) * 100}%`, width: `${(s.w / W) * 100}%`, height: `${(s.h / H) * 100}%` }}
                aria-label={`${s.label}, ${s.occupied ? `ocupada${s.check ? `, cuenta ${s.check.number}, ${mins(s.check.minutesOpen)}` : ""}` : "libre"}${s.serverName ? `, atiende ${s.serverName}` : ""}${editing ? ". Usá las flechas para moverla." : ""}`}
                onPointerDown={(e) => down(e, s)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={(e) => key(e, s)}
                onClick={() => { setSelectedId(s.id); }}
              >
                <span className={styles.label}>{s.label}</span>
                {s.occupied && s.check ? <span className={styles.meta}>{formatCrc(s.check.totalMinor)} · {mins(s.check.minutesOpen)}</span> : <span className={styles.meta}>{s.seats} sillas</span>}
                {s.serverName && <span className={styles.meta}>{s.serverName}</span>}
              </button>
            ))}
          </div>
          <div className={styles.legend} aria-hidden="true">
            <span><span className={styles.dot} style={{ background: "var(--onza-success-soft)", borderColor: "var(--onza-success-text)" }} />Libre</span>
            <span><span className={styles.dot} style={{ background: "var(--onza-warning-soft)", borderColor: "var(--onza-warning-text)" }} />Ocupada</span>
          </div>
          {unplaced.length > 0 && (
            <div className={admin.stack}>
              <h3>{editing ? "Mesas sin ubicar" : `Sin ubicar en el plano (${unplaced.length})`}</h3>
              <div className={styles.chips}>
                {unplaced.map((s) => editing
                  ? <Button key={s.id} variant="secondary" onClick={() => { const p = freeCell(spots, PLACE, PLACE); change(s.id, { ...p, w: PLACE, h: PLACE, placed: true }); setSelectedId(s.id); }}>Ubicar {s.label}</Button>
                  : <StatusBadge key={s.id} tone="neutral">{s.label}</StatusBadge>)}
              </div>
              {!editing && floor.canEdit && <p className={admin.muted}>Tocá «Editar plano» para ubicarlas.</p>}
            </div>
          )}
        </div>
        <aside className={styles.side} aria-label="Detalle de la mesa" aria-live="polite">
          {!selected ? <p className={admin.muted}>Elegí una mesa para ver su detalle.</p> : (
            <>
              <h3>{selected.label}{selected.area ? ` · ${selected.area}` : ""}</h3>
              {selected.occupied && selected.check ? (
                <div className={admin.stack}>
                  <StatusBadge tone="warning">Ocupada</StatusBadge>
                  <p>Cuenta {selected.check.number} · {selected.check.guests ?? "—"} personas · abierta hace {mins(selected.check.minutesOpen)}</p>
                  <p>Consumo: {formatCrc(selected.check.subtotalMinor)} · Total: {formatCrc(selected.check.totalMinor)}</p>
                  {selected.minSpendMinor > 0 && (
                    <p className={admin.muted}>
                      Consumo mínimo {formatCrc(selected.minSpendMinor)}{selected.check.shortfallMinor > 0 ? ` · faltan ${formatCrc(selected.check.shortfallMinor)} (informativo: no impide cobrar)` : " · cumplido"}
                    </p>
                  )}
                  <p><a className="btn secondary" href={caja}>Ir a la caja</a></p>
                </div>
              ) : <StatusBadge tone="success">Libre</StatusBadge>}
              {!editing && floor.canAssign && (
                <SelectField label="Mesero" value={selected.serverId ?? ""} disabled={busy} onChange={(e) => assign(selected, e.target.value)}>
                  <option value="">Sin asignar</option>
                  {floor.servers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </SelectField>
              )}
              {!editing && !floor.canAssign && <p className={admin.muted}>Mesero: {selected.serverName ?? "sin asignar"}</p>}
              {editing && selected.placed && (
                <div className={admin.stack}>
                  <SelectField label="Forma" value={selected.shape} onChange={(e) => {
                    const shape = e.target.value as FloorShape;
                    change(selected.id, shape === "rect" ? { shape, w: 170, h: 100 } : { shape, w: PLACE, h: PLACE });
                  }}>
                    {SHAPES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </SelectField>
                  <TextField label="Sillas" type="number" inputMode="numeric" min={1} max={50} value={selected.seats}
                    onChange={(e) => change(selected.id, { seats: clamp(Math.round(Number(e.target.value) || 1), 1, 50) }, false)} />
                  <SelectField label="Mesero habitual" value={selected.serverId ?? ""} onChange={(e) => change(selected.id, { serverId: e.target.value || null, serverName: floor.servers.find((m) => m.id === e.target.value)?.name ?? null })}>
                    <option value="">Sin asignar</option>
                    {floor.servers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </SelectField>
                  <TextField label="Consumo mínimo (₡, opcional)" inputMode="decimal" hint="Solo informa a la persona que atiende; no bloquea el cobro."
                    value={minText ?? (selected.minSpendMinor ? String(selected.minSpendMinor / 100) : "")}
                    onChange={(e) => { setMinText(e.target.value); const n = e.target.value.trim() === "" ? 0 : parseColones(e.target.value); if (n !== null) change(selected.id, { minSpendMinor: n }, false); }} />
                  <Button variant="quiet" onClick={() => { change(selected.id, { placed: false }); setSelectedId(null); }}>Quitar del plano</Button>
                </div>
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
