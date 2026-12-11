"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Notice, SelectField, StatusBadge, TextField } from "@/components/ui/primitives";
import { formatCrc, formatDate, formatPercentBps } from "@/lib/format";
import { newKey, posCommand } from "../client";
import { parseColones } from "../money";
import styles from "@/features/platform/components/platform.module.css";

export type InvItem = { id: string; name: string; unit: "ml" | "g" | "unit"; onHand: number | string; unitCost: number | string; reorderLevel: number | string; valueMinor: number; low: boolean; negative: boolean };
export type InvProduct = { id: string; name: string; size: string; priceMinor: number; netPriceMinor: number; costMinor: number; marginBp: number | null; components: { itemId: string; name: string; unit: string; quantity: number | string }[] };
export type InvOverview = {
  from: string; to: string; items: InvItem[]; products: InvProduct[];
  period: Record<string, { qtyItems: number; costMinor: number }>;
  movements: { id: string; at: string; kind: string; item: string; unit: string; qtyDelta: number | string; qtyAfter: number | string; costMinor: number; reason: string | null; supplier: string | null; product: string | null }[];
};
const UNIT = { ml: "ml", g: "g", unit: "u." } as const;
const KIND: Record<string, string> = { receive: "Recepción", adjust: "Ajuste", waste: "Merma", sale: "Venta", return: "Devolución", count: "Conteo" };
const qtyOk = (t: string) => /^\d{1,9}([.,]\d{1,3})?$/.test(t.trim());
const toQty = (t: string) => Number(t.trim().replace(",", "."));
const fmtQty = (n: number | string, unit: string) => `${Number(n).toLocaleString("es-CR", { maximumFractionDigits: 3 })} ${UNIT[unit as keyof typeof UNIT] ?? unit}`;

/** Insumos, recetas y costeo. Cantidades en la unidad base (ml, g o unidad); el costo y el margen los calcula la base. */
export function InventoryAdmin({ venueId, view, canManage }: { venueId: string; view: InvOverview; canManage: boolean }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ tone: "success" | "danger" | "warning"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [unit, setUnit] = useState<"ml" | "g" | "unit">("ml");
  const [reorder, setReorder] = useState("0");
  const [op, setOp] = useState<{ kind: "receive" | "waste"; itemId: string } | null>(null);
  const [opQty, setOpQty] = useState("");
  const [opCost, setOpCost] = useState("");
  const [opText, setOpText] = useState("");
  const [counts, setCounts] = useState<Record<string, string> | null>(null);
  const [recipeFor, setRecipeFor] = useState<string | null>(null);
  const [recipe, setRecipe] = useState<{ itemId: string; quantity: string }[]>([]);
  // Clave estable por recepción: un doble clic o un reintento no suma la mercadería dos veces.
  const receiveKey = useRef(newKey("rcv"));

  async function run(body: Record<string, unknown>, ok: string) {
    setBusy(true);
    setMsg(null);
    const r = await posCommand<Record<string, unknown>>(body);
    setBusy(false);
    setMsg(r.ok ? { tone: "success", text: ok } : { tone: "danger", text: r.message });
    if (r.ok) router.refresh();
    return r.ok ? r.result : null;
  }
  const items = view.items;
  const alerts = items.filter((i) => i.low || i.negative);
  const value = items.reduce((a, i) => a + i.valueMinor, 0);

  return (
    <div className={styles.stack}>
      {msg && <div aria-live="polite"><Notice tone={msg.tone} title={msg.tone === "success" ? "Listo" : msg.tone === "warning" ? "Revisar" : "No se pudo"}>{msg.text}</Notice></div>}

      <div className={styles.cards}>
        <div><p className={styles.muted}>Valor en existencias</p><p><strong>{formatCrc(value)}</strong></p></div>
        <div><p className={styles.muted}>Merma del período</p><p><strong>{formatCrc(view.period.waste?.costMinor ?? 0)}</strong></p></div>
        <div><p className={styles.muted}>Diferencias de conteo</p><p><strong>{formatCrc(view.period.count?.costMinor ?? 0)}</strong></p></div>
        <div><p className={styles.muted}>Consumo por ventas</p><p><strong>{formatCrc(view.period.sale?.costMinor ?? 0)}</strong></p></div>
      </div>

      {alerts.length > 0 && (
        <Notice tone="warning" title="Para revisar">
          {alerts.map((i) => `${i.name}: ${fmtQty(i.onHand, i.unit)}${i.negative ? " (negativo: falta registrar una recepción o el conteo no coincide)" : " (bajo el mínimo)"}`).join(" · ")}
        </Notice>
      )}

      <h2>Insumos</h2>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead><tr><th>Insumo</th><th>Existencias</th><th>Mínimo</th><th>Costo por unidad</th><th>Valor</th>{canManage && <th />}</tr></thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id}>
                <td>{i.name} {i.negative ? <StatusBadge tone="danger">Negativo</StatusBadge> : i.low ? <StatusBadge tone="warning">Bajo</StatusBadge> : null}</td>
                <td>{counts ? <input aria-label={`Conteo de ${i.name}`} inputMode="decimal" value={counts[i.id] ?? ""} onChange={(e) => setCounts({ ...counts, [i.id]: e.target.value })} placeholder={String(Number(i.onHand))} /> : fmtQty(i.onHand, i.unit)}</td>
                <td>{fmtQty(i.reorderLevel, i.unit)}</td>
                <td>{formatCrc(Number(i.unitCost))} / {UNIT[i.unit]}</td>
                <td>{formatCrc(i.valueMinor)}</td>
                {canManage && <td className={styles.copy}>
                  <Button size="sm" variant="secondary" onClick={() => { setOp({ kind: "receive", itemId: i.id }); setOpQty(""); setOpCost(""); setOpText(""); receiveKey.current = newKey("rcv"); }}>Recibir</Button>
                  <Button size="sm" variant="quiet" onClick={() => { setOp({ kind: "waste", itemId: i.id }); setOpQty(""); setOpText(""); }}>Merma</Button>
                </td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {items.length === 0 && <p className={styles.muted}>Todavía no hay insumos. Creá los que usan tus recetas (botellas en ml, frutas en g, latas en unidades).</p>}

      {canManage && op && (() => {
        const it = items.find((x) => x.id === op.itemId);
        if (!it) return null;
        return (
          <fieldset className={styles.stack} aria-label={op.kind === "receive" ? `Recibir ${it.name}` : `Merma de ${it.name}`}>
            <h3>{op.kind === "receive" ? `Recibir ${it.name}` : `Merma de ${it.name}`}</h3>
            <div className={styles.cards}>
              <TextField label={`Cantidad (${UNIT[it.unit]})`} inputMode="decimal" value={opQty} onChange={(e) => setOpQty(e.target.value)} />
              {op.kind === "receive" && <TextField label="Costo total (₡)" inputMode="decimal" value={opCost} onChange={(e) => setOpCost(e.target.value)} hint="Lo que pagaste por esa cantidad" />}
              <TextField label={op.kind === "receive" ? "Proveedor (opcional)" : "Motivo"} value={opText} maxLength={op.kind === "receive" ? 80 : 200} onChange={(e) => setOpText(e.target.value)} />
            </div>
            <div className={styles.copy}>
              <Button loading={busy} onClick={async () => {
                if (!qtyOk(opQty) || toQty(opQty) <= 0) return setMsg({ tone: "danger", text: "Revisá la cantidad (hasta tres decimales)." });
                if (op.kind === "receive") {
                  const cost = parseColones(opCost);
                  if (cost === null) return setMsg({ tone: "danger", text: "Revisá el costo total." });
                  const ok = await run({ command: "inventory_receive", itemId: it.id, quantity: toQty(opQty), totalCostMinor: cost, ...(opText.trim() ? { supplier: opText.trim() } : {}), idempotencyKey: receiveKey.current }, `Recepción de ${it.name} registrada.`);
                  if (ok) setOp(null);
                } else {
                  if (!opText.trim()) return setMsg({ tone: "danger", text: "La merma necesita un motivo." });
                  const ok = await run({ command: "inventory_waste", itemId: it.id, quantity: toQty(opQty), reason: opText.trim() }, `Merma de ${it.name} registrada.`);
                  if (ok) setOp(null);
                }
              }}>{op.kind === "receive" ? "Registrar recepción" : "Registrar merma"}</Button>
              <Button variant="quiet" onClick={() => setOp(null)}>Cancelar</Button>
            </div>
          </fieldset>
        );
      })()}

      {canManage && (
        <div className={styles.copy}>
          {!counts ? <Button variant="secondary" disabled={!items.length} onClick={() => setCounts({})}>Hacer conteo físico</Button> : (
            <>
              <Button loading={busy} onClick={async () => {
                const entries = Object.entries(counts).filter(([, t]) => t.trim() !== "");
                if (!entries.length) return setMsg({ tone: "danger", text: "Escribí al menos un conteo." });
                if (entries.some(([, t]) => !qtyOk(t))) return setMsg({ tone: "danger", text: "Revisá los conteos (números, hasta tres decimales)." });
                const r = await run({ command: "inventory_count", venueId, counts: entries.map(([itemId, t]) => ({ itemId, counted: toQty(t) })) }, "Conteo guardado.");
                if (r) {
                  setCounts(null);
                  const variance = Number(r.varianceMinor ?? 0);
                  if (variance !== 0) setMsg({ tone: "warning", text: `Conteo guardado. Diferencia valorizada: ${formatCrc(variance)}. Revisá recepciones y mermas sin registrar antes de sacar conclusiones.` });
                }
              }}>Guardar conteo</Button>
              <Button variant="quiet" onClick={() => setCounts(null)}>Cancelar conteo</Button>
            </>
          )}
        </div>
      )}

      {canManage && (
        <div className={styles.copy}>
          <TextField label="Nuevo insumo" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Ron añejo, limón, vaso…" />
          <SelectField label="Unidad" value={unit} onChange={(e) => setUnit(e.target.value as "ml" | "g" | "unit")}>
            <option value="ml">Mililitros (ml)</option><option value="g">Gramos (g)</option><option value="unit">Unidades</option>
          </SelectField>
          <TextField label="Mínimo" inputMode="decimal" value={reorder} onChange={(e) => setReorder(e.target.value)} />
          <Button loading={busy} disabled={!name.trim()} onClick={async () => {
            if (!qtyOk(reorder)) return setMsg({ tone: "danger", text: "Revisá el mínimo." });
            const ok = await run({ command: "inventory_item_save", venueId, name: name.trim(), unit, reorderLevel: toQty(reorder) }, "Insumo creado.");
            if (ok) { setName(""); setReorder("0"); }
          }}>Crear</Button>
        </div>
      )}

      <h2>Recetas y margen</h2>
      <p className={styles.muted}>Costo teórico: cantidades de la receta por el costo promedio de cada insumo. Margen sobre el precio sin IVA.</p>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead><tr><th>Producto</th><th>Receta</th><th>Precio sin IVA</th><th>Costo</th><th>Margen</th>{canManage && <th />}</tr></thead>
          <tbody>
            {view.products.map((p) => (
              <tr key={p.id}>
                <td>{p.name}{p.size ? ` · ${p.size}` : ""}</td>
                <td>{p.components.length ? p.components.map((c) => `${fmtQty(c.quantity, c.unit)} ${c.name}`).join(", ") : <span className={styles.muted}>Sin receta</span>}</td>
                <td>{formatCrc(p.netPriceMinor)}</td>
                <td>{p.components.length ? formatCrc(p.costMinor) : "—"}</td>
                <td>{p.marginBp === null ? "—" : <StatusBadge tone={p.marginBp < 5000 ? "warning" : "success"}>{formatPercentBps(p.marginBp)}</StatusBadge>}</td>
                {canManage && <td><Button size="sm" variant="secondary" disabled={!items.length} onClick={() => { setRecipeFor(p.id); setRecipe(p.components.map((c) => ({ itemId: c.itemId, quantity: String(Number(c.quantity)) }))); }}>Editar</Button></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canManage && recipeFor && (() => {
        const p = view.products.find((x) => x.id === recipeFor);
        if (!p) return null;
        return (
          <fieldset className={styles.stack} aria-label={`Receta de ${p.name}`}>
            <h3>Receta de {p.name} (por unidad vendida)</h3>
            {recipe.map((r, i) => (
              <div key={i} className={styles.copy}>
                <SelectField label="Insumo" value={r.itemId} onChange={(e) => setRecipe(recipe.map((x, j) => (j === i ? { ...x, itemId: e.target.value } : x)))}>
                  {items.map((it) => <option key={it.id} value={it.id}>{it.name} ({UNIT[it.unit]})</option>)}
                </SelectField>
                <TextField label="Cantidad" inputMode="decimal" value={r.quantity} onChange={(e) => setRecipe(recipe.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} />
                <Button size="sm" variant="quiet" onClick={() => setRecipe(recipe.filter((_, j) => j !== i))}>Quitar</Button>
              </div>
            ))}
            <div className={styles.copy}>
              <Button variant="secondary" onClick={() => setRecipe([...recipe, { itemId: items[0]?.id ?? "", quantity: "" }])}>Agregar insumo</Button>
              <Button loading={busy} onClick={async () => {
                if (recipe.some((r) => !r.itemId || !qtyOk(r.quantity) || toQty(r.quantity) <= 0)) return setMsg({ tone: "danger", text: "Cada insumo necesita una cantidad mayor que cero." });
                const ok = await run({ command: "recipe_set", productId: p.id, components: recipe.map((r) => ({ itemId: r.itemId, quantity: toQty(r.quantity) })) }, `Receta de ${p.name} guardada.`);
                if (ok) setRecipeFor(null);
              }}>Guardar receta</Button>
              <Button variant="quiet" onClick={() => setRecipeFor(null)}>Cancelar</Button>
            </div>
          </fieldset>
        );
      })()}

      <h2>Movimientos del período</h2>
      <p className={styles.muted}>Recepciones, mermas, conteos y devoluciones ({view.from === view.to ? view.from : `${view.from} a ${view.to}`}). Las ventas se resumen arriba.</p>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead><tr><th>Cuándo</th><th>Tipo</th><th>Insumo</th><th>Cantidad</th><th>Valor</th><th>Detalle</th></tr></thead>
          <tbody>
            {view.movements.map((m) => (
              <tr key={m.id}>
                <td>{formatDate(m.at)}</td><td>{KIND[m.kind] ?? m.kind}</td><td>{m.item}</td>
                <td>{Number(m.qtyDelta) > 0 ? "+" : ""}{fmtQty(m.qtyDelta, m.unit)}</td><td>{formatCrc(m.costMinor)}</td>
                <td>{[m.supplier, m.product, m.reason].filter(Boolean).join(" · ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
