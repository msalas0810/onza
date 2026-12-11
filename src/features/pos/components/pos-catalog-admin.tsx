"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Notice, TextField } from "@/components/ui/primitives";
import { formatCrc } from "@/lib/format";
import { posCommand } from "../client";
import { parseColones } from "../money";
import type { CatalogExtras, ModifierGroup, PosBoard } from "../types";
import styles from "@/features/platform/components/platform.module.css";

type DraftOption = { id?: string; name: string; price: string; available: boolean };
type Draft = { groupId?: string; name: string; min: string; max: string; options: DraftOption[] };
const blank = (): Draft => ({ name: "", min: "0", max: "1", options: [{ name: "", price: "0", available: true }] });
const fromGroup = (g: ModifierGroup): Draft => ({
  groupId: g.id, name: g.name, min: String(g.minSelect), max: String(g.maxSelect),
  options: g.options.map((o) => ({ id: o.id, name: o.name, price: String(o.priceDeltaMinor / 100), available: o.available })),
});

/**
 * Catálogo de caja para gerencia: modificadores (con precio que pone la base), grupos por producto, SKU, código de barras,
 * CABYS y estación de preparación. Cada guardado pasa por una RPC que valida rol y local y deja auditoría.
 */
export function PosCatalogAdmin({ board, extras, canManage }: { board: PosBoard; extras: CatalogExtras; canManage: boolean }) {
  const router = useRouter();
  const v = board.venue.id;
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);

  async function run(body: Record<string, unknown>, ok: string) {
    setBusy(true);
    setMsg(null);
    const r = await posCommand(body);
    setBusy(false);
    setMsg(r.ok ? { tone: "success", text: ok } : { tone: "danger", text: r.message });
    if (r.ok) router.refresh();
    return r.ok;
  }

  async function saveDraft(d: Draft) {
    const min = Number(d.min), max = Number(d.max);
    const options = d.options.filter((o) => o.name.trim());
    const prices = options.map((o) => parseColones(o.price || "0"));
    if (!d.name.trim() || !options.length || prices.some((p) => p === null) || !Number.isInteger(min) || !Number.isInteger(max) || min > max || max < 1)
      return setMsg({ tone: "danger", text: "Revise el nombre, las opciones, los precios y el mínimo/máximo." });
    const ok = await run({
      command: "modifier_group_save", venueId: v, ...(d.groupId ? { groupId: d.groupId } : {}), name: d.name.trim(), minSelect: min, maxSelect: max,
      options: options.map((o, i) => ({ ...(o.id ? { id: o.id } : {}), name: o.name.trim(), priceDeltaMinor: prices[i], available: o.available })),
    }, "Grupo guardado.");
    if (ok) setDraft(null);
  }

  const products = board.catalog.flatMap((c) => c.products.map((p) => ({ ...p, category: c.label })));

  return (
    <div className={styles.stack}>
      {msg && <div aria-live="polite"><Notice tone={msg.tone} title={msg.tone === "success" ? "Listo" : "No se pudo"}>{msg.text}</Notice></div>}

      <h2>Modificadores</h2>
      <p className={styles.muted}>Tamaños, términos, extras o «sin hielo». El precio adicional lo calcula la base al agregar el producto; si después cambia, las cuentas ya abiertas no se modifican.</p>
      {extras.groups.length === 0 && <p className={styles.muted}>Todavía no hay grupos.</p>}
      <ul className={styles.stack}>
        {extras.groups.map((g) => (
          <li key={g.id} className={styles.copy}>
            <span><strong>{g.name}</strong> · {g.minSelect === 0 ? "opcional" : `mín. ${g.minSelect}`}, máx. {g.maxSelect} · {g.options.map((o) => `${o.name}${o.priceDeltaMinor ? ` (+${formatCrc(o.priceDeltaMinor)})` : ""}${o.available ? "" : " — agotado"}`).join(", ")}</span>
            {canManage && <Button size="sm" variant="secondary" onClick={() => setDraft(fromGroup(g))}>Editar</Button>}
            {canManage && <Button size="sm" variant="quiet" onClick={() => run({ command: "modifier_group_archive", groupId: g.id }, "Grupo archivado.")}>Archivar</Button>}
          </li>
        ))}
      </ul>
      {canManage && !draft && <p><Button variant="secondary" onClick={() => setDraft(blank())}>Nuevo grupo</Button></p>}
      {canManage && draft && (
        <fieldset className={styles.stack} aria-label={draft.groupId ? "Editar grupo" : "Nuevo grupo"}>
          <div className={styles.cards}>
            <TextField label="Nombre del grupo" value={draft.name} maxLength={60} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Tamaño, Término, Extras…" />
            <TextField label="Mínimo a elegir" inputMode="numeric" value={draft.min} onChange={(e) => setDraft({ ...draft, min: e.target.value })} hint="0 = opcional" />
            <TextField label="Máximo a elegir" inputMode="numeric" value={draft.max} onChange={(e) => setDraft({ ...draft, max: e.target.value })} />
          </div>
          {draft.options.map((o, i) => (
            <div key={o.id ?? `n${i}`} className={styles.copy}>
              <TextField label={`Opción ${i + 1}`} value={o.name} maxLength={60} onChange={(e) => setDraft({ ...draft, options: draft.options.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
              <TextField label="Precio adicional (₡)" inputMode="decimal" value={o.price} onChange={(e) => setDraft({ ...draft, options: draft.options.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)) })} />
              <label className="row"><input type="checkbox" checked={o.available} onChange={(e) => setDraft({ ...draft, options: draft.options.map((x, j) => (j === i ? { ...x, available: e.target.checked } : x)) })} /> Disponible</label>
              <Button size="sm" variant="quiet" disabled={draft.options.length === 1} onClick={() => setDraft({ ...draft, options: draft.options.filter((_, j) => j !== i) })}>Quitar</Button>
            </div>
          ))}
          <div className={styles.copy}>
            <Button variant="secondary" disabled={draft.options.length >= 40} onClick={() => setDraft({ ...draft, options: [...draft.options, { name: "", price: "0", available: true }] })}>Otra opción</Button>
            <Button loading={busy} onClick={() => saveDraft(draft)}>Guardar grupo</Button>
            <Button variant="quiet" onClick={() => setDraft(null)}>Cancelar</Button>
          </div>
        </fieldset>
      )}

      <h2>Productos en caja</h2>
      <p className={styles.muted}>Grupos de modificadores, SKU, código de barras (para lector), CABYS de 13 dígitos (catálogo de Hacienda, para la futura factura electrónica) y estación donde se prepara.</p>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead><tr><th>Producto</th><th>Modificadores</th><th>Códigos y estación</th></tr></thead>
          <tbody>
            {products.map((p) => <ProductRow key={p.id} product={p} extras={extras} canManage={canManage} busy={busy} run={run} />)}
          </tbody>
        </table>
      </div>

      <h2>Estación por categoría</h2>
      <p className={styles.muted}>Si un producto no tiene estación propia, va a la de su categoría; si tampoco tiene, a «bar».</p>
      <div className={styles.cards}>
        {board.catalog.map((c) => <CategoryStation key={c.id} id={c.id} label={c.label} value={extras.categoryStations[c.id] ?? ""} canManage={canManage} busy={busy} run={run} />)}
      </div>
    </div>
  );
}

type Run = (body: Record<string, unknown>, ok: string) => Promise<boolean>;

function ProductRow({ product, extras, canManage, busy, run }: { product: { id: string; name: string; size: string; category: string }; extras: CatalogExtras; canManage: boolean; busy: boolean; run: Run }) {
  const code = extras.codes[product.id];
  const [groups, setGroups] = useState<string[]>(extras.productGroups[product.id] ?? []);
  const [sku, setSku] = useState(code?.sku ?? "");
  const [barcode, setBarcode] = useState(code?.barcode ?? "");
  const [cabys, setCabys] = useState(code?.cabysCode ?? "");
  const [station, setStation] = useState(code?.station ?? "");
  const label = `${product.name}${product.size ? ` · ${product.size}` : ""}`;
  return (
    <tr>
      <td><strong>{label}</strong><br /><span className={styles.muted}>{product.category}</span></td>
      <td>
        {extras.groups.length === 0 ? <span className={styles.muted}>—</span> : (
          <fieldset aria-label={`Modificadores de ${label}`} className={styles.stack}>
            {extras.groups.map((g) => (
              <label key={g.id} className="row"><input type="checkbox" disabled={!canManage} checked={groups.includes(g.id)}
                onChange={(e) => setGroups((cur) => (e.target.checked ? [...cur, g.id] : cur.filter((x) => x !== g.id)))} /> {g.name}</label>
            ))}
            {canManage && <Button size="sm" variant="secondary" loading={busy} onClick={() => run({ command: "product_modifiers_set", productId: product.id, groupIds: groups }, `Modificadores de ${label} guardados.`)}>Guardar grupos</Button>}
          </fieldset>
        )}
      </td>
      <td>
        <div className={styles.stack}>
          <TextField label="SKU" value={sku} maxLength={40} disabled={!canManage} onChange={(e) => setSku(e.target.value)} />
          <TextField label="Código de barras" value={barcode} maxLength={40} disabled={!canManage} onChange={(e) => setBarcode(e.target.value)} />
          <TextField label="CABYS" inputMode="numeric" value={cabys} maxLength={13} disabled={!canManage} onChange={(e) => setCabys(e.target.value.replace(/\D/g, ""))} hint="13 dígitos" />
          <TextField label="Estación" value={station} maxLength={30} disabled={!canManage} onChange={(e) => setStation(e.target.value)} placeholder="bar, cocina…" />
          {canManage && <Button size="sm" variant="secondary" loading={busy} disabled={cabys.length > 0 && cabys.length !== 13}
            onClick={() => run({ command: "product_codes_save", productId: product.id, sku, barcode, cabysCode: cabys, station }, `Códigos de ${label} guardados.`)}>Guardar códigos</Button>}
        </div>
      </td>
    </tr>
  );
}

function CategoryStation({ id, label, value, canManage, busy, run }: { id: string; label: string; value: string; canManage: boolean; busy: boolean; run: Run }) {
  const [station, setStation] = useState(value);
  return (
    <div className={styles.stack}>
      <TextField label={label} value={station} maxLength={30} disabled={!canManage} onChange={(e) => setStation(e.target.value)} placeholder="bar" />
      {canManage && <Button size="sm" variant="secondary" loading={busy} onClick={() => run({ command: "category_station_save", categoryId: id, station }, `Estación de ${label} guardada.`)}>Guardar</Button>}
    </div>
  );
}
