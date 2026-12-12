"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, Pencil, RotateCcw } from "lucide-react";
import { Button, Notice, SelectField, StatusBadge, TextField, Toggle } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/sheet";
import { formatCrc } from "@/lib/format";
import { posCommand } from "../client";
import { parseColones } from "../money";
import type { PosBoard } from "../types";
import styles from "@/features/platform/components/platform.module.css";

export type PriceRule = {
  id: string; name: string; kind: "happy_hour" | "schedule" | "event" | "quantity" | "promo"; productIds: string[] | null; categoryIds: string[] | null;
  days: number[]; startsAt: string | null; endsAt: string | null; validFrom: string | null; validTo: string | null; minQty: number;
  effect: "percent" | "amount_off" | "fixed_price"; value: number; priority: number; active: boolean; archived: boolean;
};
export type PriceRules = { now: string; rules: PriceRule[] };

const KIND: Record<PriceRule["kind"], string> = { happy_hour: "Happy hour", schedule: "Precio por horario", event: "Precio de evento", quantity: "Descuento por cantidad", promo: "Promoción" };
const EFFECT: Record<PriceRule["effect"], string> = { percent: "Porcentaje de descuento", amount_off: "Monto de descuento (₡)", fixed_price: "Precio fijo (₡)" };
const DAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

type Form = {
  id: string | null; name: string; kind: PriceRule["kind"]; effect: PriceRule["effect"]; value: string; productIds: string[]; categoryIds: string[]; days: number[];
  startsAt: string; endsAt: string; validFrom: string; validTo: string; minQty: string; priority: string; active: boolean;
};
const BLANK: Form = { id: null, name: "", kind: "happy_hour", effect: "percent", value: "", productIds: [], categoryIds: [], days: [0, 1, 2, 3, 4, 5, 6], startsAt: "", endsAt: "", validFrom: "", validTo: "", minQty: "1", priority: "0", active: true };

function describe(r: PriceRule) {
  const eff = r.effect === "percent" ? `${r.value / 100} % menos` : r.effect === "amount_off" ? `${formatCrc(r.value)} menos` : `a ${formatCrc(r.value)}`;
  const when = [
    r.startsAt && r.endsAt ? `${r.startsAt}–${r.endsAt}` : null,
    r.days.length < 7 ? r.days.map((d) => DAYS[d]).join(", ") : null,
    r.validFrom || r.validTo ? `${r.validFrom ?? "…"} a ${r.validTo ?? "…"}` : null,
    r.minQty > 1 ? `desde ${r.minQty} unidades` : null,
  ].filter(Boolean);
  return `${eff}${when.length ? " · " + when.join(" · ") : ""}`;
}

/**
 * Reglas de precio de la caja (happy hour, horario, evento, cantidad, promoción). La base elige el mejor precio para el cliente y nunca lo sube sobre el de lista;
 * la línea vendida conserva la regla aplicada. Archivar es reversible: las cuentas ya cobradas no cambian.
 */
export function PriceRulesPanel({ venueId, data, catalog, canManage }: { venueId: string; data: PriceRules; catalog: PosBoard["catalog"]; canManage: boolean }) {
  const router = useRouter();
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [last, setLast] = useState<{ id: string; name: string } | null>(null);

  const active = data.rules.filter((r) => !r.archived);
  const archived = data.rules.filter((r) => r.archived);
  const set = (patch: Partial<Form>) => setForm((f) => (f ? { ...f, ...patch } : f));
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const open = (r?: PriceRule) => {
    setError(null);
    setForm(r ? {
      id: r.id, name: r.name, kind: r.kind, effect: r.effect, value: String(r.value / 100), productIds: r.productIds ?? [], categoryIds: r.categoryIds ?? [],
      days: r.days, startsAt: r.startsAt ?? "", endsAt: r.endsAt ?? "", validFrom: r.validFrom ?? "", validTo: r.validTo ?? "", minQty: String(r.minQty), priority: String(r.priority), active: r.active,
    } : BLANK);
  };
  const save = async () => {
    if (!form) return;
    const raw = form.value.replace(",", ".").trim();
    const value = form.effect === "percent" ? (/^\d{1,3}(\.\d{1,2})?$/.test(raw) ? Math.round(Number(raw) * 100) : null) : parseColones(form.value);
    if (!form.name.trim() || value === null || (form.effect === "percent" && value > 10000)) return setError("Revisá el nombre y el valor (el porcentaje va de 0 a 100).");
    if ((form.startsAt === "") !== (form.endsAt === "")) return setError("Indicá la hora de inicio y la de fin, o ninguna.");
    if (form.days.length === 0) return setError("Elegí al menos un día.");
    setBusy(true);
    const r = await posCommand({
      command: "price_rule_save", venueId, ...(form.id ? { ruleId: form.id } : {}), name: form.name.trim(), kind: form.kind, effect: form.effect, value,
      productIds: form.productIds, categoryIds: form.categoryIds, days: form.days, startsAt: form.startsAt || null, endsAt: form.endsAt || null,
      validFrom: form.validFrom || null, validTo: form.validTo || null, minQty: Math.max(1, Math.round(Number(form.minQty) || 1)),
      priority: Math.max(0, Math.round(Number(form.priority) || 0)), active: form.active,
    });
    setBusy(false);
    if (!r.ok) return setError(r.message);
    setForm(null);
    setMsg({ tone: "success", text: form.id ? "Regla actualizada." : "Regla creada." });
    router.refresh();
  };
  const archive = async (rule: PriceRule, archivedFlag: boolean) => {
    setBusy(true);
    const r = await posCommand({ command: "price_rule_archive", ruleId: rule.id, archived: archivedFlag });
    setBusy(false);
    if (!r.ok) return setMsg({ tone: "danger", text: r.message });
    setLast(archivedFlag ? { id: rule.id, name: rule.name } : null);
    setMsg({ tone: "success", text: archivedFlag ? `«${rule.name}» archivada. Las cuentas ya cobradas no cambian.` : `«${rule.name}» restaurada.` });
    router.refresh();
  };

  const scope = (r: PriceRule) => {
    const names = catalog.flatMap((c) => c.products).filter((p) => r.productIds?.includes(p.id)).map((p) => p.name);
    const cats = catalog.filter((c) => r.categoryIds?.includes(c.id)).map((c) => c.label);
    const all = [...cats, ...names];
    return all.length === 0 ? "Todo el menú" : all.length > 4 ? `${all.slice(0, 4).join(", ")} y ${all.length - 4} más` : all.join(", ");
  };

  return (
    <div className={styles.stack}>
      <h2>Reglas de precio</h2>
      <p className={styles.muted}>Se aplican en la caja. Si varias coinciden, gana el mejor precio para el cliente; nunca se cobra más que el precio de lista. El pedido digital todavía usa el precio de lista.</p>
      {msg && (
        <div aria-live="polite">
          <Notice tone={msg.tone} title={msg.tone === "success" ? "Listo" : "No se pudo"}>
            {msg.text} {last && canManage && <Button variant="quiet" size="sm" onClick={() => { const r = archived.find((x) => x.id === last.id); if (r) void archive(r, false); }}><RotateCcw size={16} aria-hidden="true" /> Deshacer</Button>}
          </Notice>
        </div>
      )}
      {canManage && <p><Button onClick={() => open()}>Nueva regla</Button></p>}
      {active.length === 0 ? <p className={styles.muted}>No hay reglas activas.</p> : (
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead><tr><th>Regla</th><th>Aplica a</th><th>Efecto</th><th>Estado</th>{canManage && <th>Acciones</th>}</tr></thead>
            <tbody>
              {active.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.name}</strong><br /><span className={styles.muted}>{KIND[r.kind]}</span></td>
                  <td>{scope(r)}</td><td>{describe(r)}</td>
                  <td><StatusBadge tone={r.active ? "success" : "neutral"}>{r.active ? "Activa" : "Pausada"}</StatusBadge></td>
                  {canManage && (
                    <td>
                      <span className="row wrap">
                        <Button variant="secondary" size="sm" onClick={() => open(r)}><Pencil size={16} aria-hidden="true" /> Editar</Button>
                        <Button variant="quiet" size="sm" disabled={busy} onClick={() => archive(r, true)}><Archive size={16} aria-hidden="true" /> Archivar</Button>
                      </span>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {archived.length > 0 && (
        <details>
          <summary>Archivadas ({archived.length})</summary>
          <ul className={styles.stack}>
            {archived.map((r) => (
              <li key={r.id} className="row wrap">
                <span className="grow">{r.name} · {describe(r)}</span>
                {canManage && <Button variant="secondary" size="sm" disabled={busy} onClick={() => archive(r, false)}><RotateCcw size={16} aria-hidden="true" /> Restaurar</Button>}
              </li>
            ))}
          </ul>
        </details>
      )}
      <Sheet open={!!form} onOpenChange={(o) => !o && setForm(null)} title={form?.id ? "Editar regla" : "Nueva regla"} description="Los cambios aplican a las próximas ventas." cancel="Cancelar"
        actions={<Button block loading={busy} onClick={save}>Guardar regla</Button>}>
        {form && (
          <div className={styles.stack}>
            {error && <div aria-live="polite"><Notice tone="danger" title="Revisá">{error}</Notice></div>}
            <TextField label="Nombre" value={form.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} />
            <SelectField label="Tipo" value={form.kind} onChange={(e) => set({ kind: e.target.value as Form["kind"] })}>
              {Object.entries(KIND).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </SelectField>
            <SelectField label="Efecto" value={form.effect} onChange={(e) => set({ effect: e.target.value as Form["effect"] })}>
              {Object.entries(EFFECT).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </SelectField>
            <TextField label={form.effect === "percent" ? "Porcentaje (0–100)" : "Monto (₡)"} inputMode="decimal" value={form.value} onChange={(e) => set({ value: e.target.value })} />
            {form.kind === "quantity" && <TextField label="Cantidad mínima" type="number" inputMode="numeric" min={1} value={form.minQty} onChange={(e) => set({ minQty: e.target.value })} />}
            <fieldset className={styles.stack}>
              <legend>Días</legend>
              <div className="row wrap">{DAYS.map((d, i) => <Toggle key={d} label={d} checked={form.days.includes(i)} onChange={() => set({ days: toggle(form.days, i) })} />)}</div>
            </fieldset>
            <div className={styles.cards}>
              <TextField label="Desde la hora" type="time" value={form.startsAt} onChange={(e) => set({ startsAt: e.target.value })} hint="Puede cruzar la medianoche" />
              <TextField label="Hasta la hora" type="time" value={form.endsAt} onChange={(e) => set({ endsAt: e.target.value })} />
              <TextField label="Válida desde" type="date" value={form.validFrom} onChange={(e) => set({ validFrom: e.target.value })} />
              <TextField label="Válida hasta" type="date" value={form.validTo} onChange={(e) => set({ validTo: e.target.value })} />
            </div>
            <fieldset className={styles.stack}>
              <legend>Productos (vacío = todo el menú)</legend>
              {catalog.map((c) => (
                <details key={c.id}>
                  <summary>{c.label}</summary>
                  <Toggle label={`Toda la categoría ${c.label}`} checked={form.categoryIds.includes(c.id)} onChange={() => set({ categoryIds: toggle(form.categoryIds, c.id) })} />
                  {c.products.map((p) => <Toggle key={p.id} label={`${p.name}${p.size ? ` (${p.size})` : ""}`} checked={form.productIds.includes(p.id)} onChange={() => set({ productIds: toggle(form.productIds, p.id) })} />)}
                </details>
              ))}
            </fieldset>
            <TextField label="Prioridad" type="number" inputMode="numeric" min={0} max={1000} value={form.priority} onChange={(e) => set({ priority: e.target.value })} hint="Desempata reglas con el mismo precio" />
            <Toggle label="Regla activa" checked={form.active} onChange={(v) => set({ active: v })} />
          </div>
        )}
      </Sheet>
    </div>
  );
}
