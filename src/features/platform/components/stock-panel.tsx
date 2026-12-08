"use client";
import { formatDateTimeSeconds } from "@/lib/format";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Notice } from "@/components/ui/primitives";
import { panelCommand } from "./panel-command";
import styles from "./platform.module.css";

export type StockProduct = { id: string; name: string; available: boolean; qty: number | null; alert_at: number | null; tracked: boolean; auto_off: boolean; low: boolean };
export type StockMovement = { id: string; product: string; kind: "initial" | "adjust" | "sale" | "restock"; delta: number; after: number; reason: string | null; created_at: string; order: string | null };
const KIND: Record<StockMovement["kind"], string> = { initial: "Stock inicial", adjust: "Ajuste", sale: "Venta", restock: "Devolución de pedido anulado" };

/** Inventario del local: control de unidades por producto. Sin control = ilimitado. Al llegar a 0 el producto se apaga solo; al reponer vuelve. */
export function StockPanel({ products, movements, canEdit }: { products: StockProduct[]; movements: StockMovement[]; canEdit: boolean }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, { qty: string; alert: string; delta: string; reason: string }>>({});
  const get = (p: StockProduct) => draft[p.id] ?? { qty: p.qty?.toString() ?? "", alert: p.alert_at?.toString() ?? "", delta: "", reason: "" };
  const set = (p: StockProduct, patch: Partial<ReturnType<typeof get>>) => setDraft((d) => ({ ...d, [p.id]: { ...get(p), ...patch } }));
  const int = (v: string) => (/^\d{1,6}$/.test(v.trim()) ? Number(v) : null);

  async function run(p: StockProduct, body: Record<string, unknown>, ok: string) {
    setBusy(p.id);
    setMsg(null);
    const r = await panelCommand(body);
    setBusy(null);
    if (r.ok) {
      setMsg({ tone: "success", text: ok });
      setDraft((d) => { const next = { ...d }; delete next[p.id]; return next; });
      router.refresh();
    } else setMsg({ tone: "danger", text: r.message });
  }
  const save = (p: StockProduct) => {
    const d = get(p);
    const qty = int(d.qty);
    if (qty === null) return setMsg({ tone: "danger", text: "Escriba las unidades como un número entero (0 o más)." });
    const alert = d.alert.trim() === "" ? null : int(d.alert);
    if (d.alert.trim() !== "" && alert === null) return setMsg({ tone: "danger", text: "El aviso de poco stock debe ser un número entero." });
    return run(p, { command: "stock_set", productId: p.id, stockQty: qty, alertAt: alert }, `Stock de ${p.name} guardado.`);
  };
  const adjust = (p: StockProduct) => {
    const d = get(p);
    const n = /^-?\d{1,6}$/.test(d.delta.trim()) ? Number(d.delta) : 0;
    if (!n) return setMsg({ tone: "danger", text: "Escriba cuántas unidades suma (por ejemplo 12) o resta (por ejemplo -3)." });
    return run(p, { command: "stock_adjust", productId: p.id, delta: n, reason: d.reason.trim() || undefined }, `Stock de ${p.name} ajustado.`);
  };

  const low = products.filter((p) => p.low || (p.tracked && p.qty === 0));
  return (
    <div className={styles.stack}>
      {msg && <div aria-live="polite"><Notice tone={msg.tone === "success" ? "success" : "danger"} title={msg.tone === "success" ? "Listo" : "No se pudo"}>{msg.text}</Notice></div>}
      {low.length > 0 && (
        <Notice tone="warning" title="Poco stock">
          {low.map((p) => `${p.name} (${p.qty ?? 0})`).join(", ")}
        </Notice>
      )}
      <p className={styles.muted}>Un producto sin cifra no tiene límite. Con cifra, cada pedido descuenta sus unidades y nunca se vende más de lo que hay; si un pedido se anula antes de prepararse, las unidades vuelven.</p>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead><tr><th>Producto</th><th>Estado</th><th>Unidades</th><th>Avisar en</th>{canEdit && <th>Ajustar (±)</th>}{canEdit && <th />}</tr></thead>
          <tbody>
            {products.map((p) => {
              const d = get(p);
              return (
                <tr key={p.id}>
                  <td>{p.name}</td>
                  <td>{!p.available ? (p.auto_off ? "Agotado (automático)" : "No disponible") : p.low ? "Poco stock" : p.tracked ? "Disponible" : "Ilimitado"}</td>
                  <td>
                    {canEdit ? <input className={styles.cellInput} aria-label={`Unidades de ${p.name}`} inputMode="numeric" placeholder="Sin límite" value={d.qty} onChange={(e) => set(p, { qty: e.target.value })} /> : (p.qty ?? "Sin límite")}
                  </td>
                  <td>{canEdit ? <input className={styles.cellInput} aria-label={`Aviso de ${p.name}`} inputMode="numeric" placeholder="—" value={d.alert} onChange={(e) => set(p, { alert: e.target.value })} /> : (p.alert_at ?? "—")}</td>
                  {canEdit && (
                    <td>
                      <span className={styles.copy}>
                        <input className={styles.cellInput} aria-label={`Ajuste de ${p.name}`} inputMode="numeric" placeholder="+12 / -3" value={d.delta} disabled={!p.tracked} onChange={(e) => set(p, { delta: e.target.value })} />
                        <input className={styles.cellInput} aria-label={`Motivo para ${p.name}`} placeholder="Motivo" value={d.reason} disabled={!p.tracked} onChange={(e) => set(p, { reason: e.target.value })} />
                        <Button type="button" variant="secondary" loading={busy === p.id} disabled={!p.tracked || !d.delta} onClick={() => adjust(p)}>Ajustar</Button>
                      </span>
                    </td>
                  )}
                  {canEdit && (
                    <td>
                      <span className={styles.copy}>
                        <Button type="button" loading={busy === p.id} disabled={d.qty.trim() === "" || (d.qty === (p.qty?.toString() ?? "") && d.alert === (p.alert_at?.toString() ?? ""))} onClick={() => save(p)}>Guardar</Button>
                        {p.tracked && <Button type="button" variant="secondary" loading={busy === p.id} onClick={() => run(p, { command: "stock_set", productId: p.id, stockQty: null }, `${p.name} vuelve a ser ilimitado.`)}>Sin límite</Button>}
                      </span>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <h2>Últimos movimientos</h2>
      {movements.length === 0 ? <p className={styles.muted}>Todavía no hay movimientos.</p> : (
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead><tr><th>Cuándo</th><th>Producto</th><th>Movimiento</th><th>Cambio</th><th>Quedan</th><th>Detalle</th></tr></thead>
            <tbody>
              {movements.map((m) => (
                <tr key={m.id}>
                  <td>{formatDateTimeSeconds(m.created_at)}</td><td>{m.product}</td><td>{KIND[m.kind]}</td>
                  <td>{m.delta > 0 ? `+${m.delta}` : m.delta}</td><td>{m.after}</td><td>{m.order ? `Pedido #${m.order}` : (m.reason ?? "")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
