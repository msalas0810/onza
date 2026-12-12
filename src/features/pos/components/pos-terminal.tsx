"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Minus, Plus, Printer, Send, Star } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button, EmptyState, Notice, SelectField, StatusBadge, TextField, buttonClass } from "@/components/ui/primitives";
import { formatCrc, formatClock } from "@/lib/format";
import { newKey, posCommand } from "../client";
import { enqueueOffline } from "../offline/runtime";
import { OfflineBar } from "./offline-bar";
import { useStored, writeStored } from "../local-store";
import { parseColones } from "../money";
import { EMPTY_EXTRAS, LEVEL, METHOD_LABEL, type CatalogExtras, type PosBoard, type PosCheck, type SessionSummary } from "../types";
import { ModifierSheet, type ModifierChoice } from "./modifier-sheet";
import { ClockButton } from "./clock-button";
import { PRINTER_KEY, kickDrawerIfGranted, readPrinter } from "../printing/transport";
import { ThermalButtons } from "./thermal-buttons";
import { FiscalCheckSheet } from "./fiscal-check-sheet";
import { ApprovalSheet } from "./approval-sheet";
import { PaySheet, type DraftTender } from "./pay-sheet";
import { CashMoveSheet, CloseSessionSheet, OpenSessionSheet, SessionReport } from "./session-sheets";
import styles from "./pos.module.css";

type Dialog = null | "open" | "close" | "cash" | "pay" | "discount" | "move" | "merge" | "reason" | "pin" | "report" | "refund" | "name" | "fiscal";
type Pending = { body: Record<string, unknown>; label: string; then?: (result: unknown) => void };
const KIND_LABEL = { quick: "Rápida", tab: "Cuenta", table: "Mesa" } as const;

/**
 * Caja táctil del local. La pantalla orquesta; cada acción es un comando que la base valida (rol, precios, stock, saldo).
 * Lo sensible (cortesía, anulación enviada, descuento alto, devolución, retiro grande) pide autorización de gerencia con PIN.
 */
export function PosTerminal({ initial, extras = EMPTY_EXTRAS }: { initial: PosBoard; extras?: CatalogExtras }) {
  const [board, setBoard] = useState(initial);
  const venueId = board.venue.id;
  const storageKey = `onza.pos.terminal.${venueId}`;
  const storedTerminal = useStored(storageKey);
  const terminalId = board.terminals.some((t) => t.id === storedTerminal) ? storedTerminal : board.terminals.find((t) => t.kind === "register" || t.kind === "handheld")?.id ?? "";
  const favKey = `onza.pos.fav.${venueId}`;
  const storedFav = useStored(favKey);
  const [check, setCheck] = useState<PosCheck | null>(null);
  const [category, setCategory] = useState<string>("fav");
  const [query, setQuery] = useState("");
  const [modFor, setModFor] = useState<{ id: string; name: string; priceMinor: number } | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: "success" | "danger" | "warning"; text: string } | null>(null);
  const [approval, setApproval] = useState<Pending | null>(null);
  const [approvalError, setApprovalError] = useState<string | null>(null);
  const [reasonFor, setReasonFor] = useState<{ title: string; build: (reason: string) => Record<string, unknown>; label: string } | null>(null);
  const [selected, setSelected] = useState<Record<string, number>>({});
  const [report, setReport] = useState<SessionSummary | null>(null);
  const favorites = useMemo<Record<string, number>>(() => {
    try {
      return storedFav ? (JSON.parse(storedFav) as Record<string, number>) : {};
    } catch {
      return {};
    }
  }, [storedFav]);
  // Clave de cobro estable mientras la hoja está abierta: un doble toque o un reintento tras un corte no cobra dos veces.
  const payKey = useRef(newKey("pay"));
  // Cobro de un toque (efectivo exacto): su propia clave por cuenta y saldo, para que un reintento tras un corte no cobre dos veces.
  const quickKey = useRef<{ id: string; due: number; key: string } | null>(null);
  const [refundTender, setRefundTender] = useState<string | null>(null);

  const terminal = board.terminals.find((t) => t.id === terminalId) ?? null;
  const session = terminal?.session ?? null;
  const canCash = board.level >= LEVEL.cash;
  const canManage = board.level >= LEVEL.manage;

  const refreshBoard = useCallback(async () => {
    const r = await posCommand<PosBoard>({ command: "board", venueId });
    if (r.ok) setBoard(r.result);
  }, [venueId]);
  const refreshCheck = useCallback(async (id: string) => {
    const r = await posCommand<PosCheck>({ command: "check_get", checkId: id });
    if (r.ok) setCheck(r.result);
  }, []);

  // Varias cajas en el mismo local: cada 15 s (con la pestaña visible) se vuelve a leer el tablero y la cuenta abierta.
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState !== "visible" || busy || dialog) return;
      void refreshBoard();
      if (check?.status === "open") void refreshCheck(check.id);
    }, 15000);
    return () => window.clearInterval(id);
  }, [busy, dialog, check, refreshBoard, refreshCheck]);

  /** Ejecuta un comando. Si la base pide autorización, abre el PIN y lo reintenta con ella. */
  async function run<T>(body: Record<string, unknown>, label: string, then?: (result: T) => void) {
    setBusy(true);
    setError(null);
    const r = await posCommand<T>(body);
    setBusy(false);
    if (r.ok) {
      then?.(r.result);
      return r.result;
    }
    if (r.error === "CONNECTION_ERROR") {
      // Sin internet: lo idempotente y sin banco (cuentas, productos, cocina, efectivo) queda guardado y se envía solo.
      const q = await enqueueOffline(body);
      if (q.ok) { setBanner({ tone: "warning", text: `${label}: sin conexión, guardado en este dispositivo (${q.pending} pendiente${q.pending === 1 ? "" : "s"}). Se envía solo al volver la señal.` }); return null; }
      setError(q.reason);
      setBanner({ tone: "danger", text: q.reason });
      return null;
    }
    if (r.error === "APPROVAL_REQUIRED" || r.error === "APPROVAL_INVALID") {
      setApproval({ body, label, then: then as (result: unknown) => void });
      setApprovalError(r.error === "APPROVAL_INVALID" ? r.message : null);
      return null;
    }
    setError(r.message);
    setBanner({ tone: "danger", text: r.message });
    return null;
  }
  async function approve(a: { userId: string; pin: string }) {
    if (!approval) return;
    const r = await posCommand({ ...approval.body, approval: a });
    if (r.ok) {
      approval.then?.(r.result);
      setApproval(null);
      setApprovalError(null);
    } else setApprovalError(r.message);
  }

  const paidBanner = (c: PosCheck) => {
    // Gaveta: solo si la caja cobró efectivo en esta cuenta y la persona ya autorizó la impresora en este navegador.
    const cfg = readPrinter(window.localStorage.getItem(PRINTER_KEY) || "{}");
    if (cfg.openDrawerOnCash && c.tenders.some((t) => t.method === "cash" && t.status === "captured")) void kickDrawerIfGranted(cfg.drawerPin, cfg.baudRate);
    setBanner({ tone: "success", text: c.status === "paid" ? `Cuenta #${c.number} pagada.` : `Pago parcial registrado. Saldo ${formatCrc(c.dueMinor)}.` });
  };
  async function quickCash() {
    if (!check || !session) return;
    const known = quickKey.current;
    const q = known && known.id === check.id && known.due === check.dueMinor ? known : { id: check.id, due: check.dueMinor, key: newKey("pay") };
    quickKey.current = q;
    await run<{ check: PosCheck }>({ command: "check_pay", checkId: check.id, sessionId: session.id, tenders: [{ method: "cash", amountMinor: check.dueMinor }], idempotencyKey: q.key }, "Cobrar", (r) => {
      quickKey.current = null;
      asCheck(r.check);
      paidBanner(r.check);
    });
  }

  const asCheck = (result: unknown) => {
    const c = result as PosCheck;
    setCheck(c);
    void refreshBoard();
  };

  async function openCheck(kind: "quick" | "tab" | "table", extra: Record<string, unknown> = {}) {
    await run<PosCheck>({ command: "check_open", venueId, kind, sessionId: session?.id, idempotencyKey: newKey("open"), ...extra }, "Abrir cuenta", asCheck);
  }
  const groupsFor = (productId: string) => (extras.productGroups[productId] ?? []).map((g) => extras.groups.find((x) => x.id === g)).filter((g) => g !== undefined);
  /** Con grupos de modificadores, primero se eligen; sin grupos (o al repetir una línea) se agrega directo. */
  async function addProduct(productId: string, priceMinor: number, choice?: ModifierChoice) {
    if (!choice && groupsFor(productId).length > 0) {
      const p = products.find((x) => x.id === productId);
      setModFor({ id: productId, name: p ? `${p.name}${p.size ? ` · ${p.size}` : ""}` : "producto", priceMinor });
      return;
    }
    let target = check;
    if (!target || target.status !== "open") {
      target = await run<PosCheck>({ command: "check_open", venueId, kind: "quick", sessionId: session?.id, idempotencyKey: newKey("open") }, "Abrir cuenta");
      if (!target) return;
    }
    const next = { ...favorites, [productId]: (favorites[productId] ?? 0) + 1 };
    writeStored(favKey, JSON.stringify(next));
    await run<PosCheck>({ command: "check_add", checkId: target.id, items: [{ productId, quantity: 1, expectedPriceMinor: priceMinor, ...(choice?.modifierIds.length ? { modifierIds: choice.modifierIds } : {}), ...(choice?.note ? { note: choice.note } : {}) }], idempotencyKey: newKey("add") }, "Agregar", asCheck);
  }

  // El compilador de React memoiza estos cálculos; no hace falta useMemo.
  const products = board.catalog.flatMap((c) => c.products.map((p) => ({ ...p, categoryId: c.id })));
  /** Lector de código de barras (funciona como teclado: escribe el código y Enter) o SKU exacto. */
  const byCode = (raw: string) => {
    const q = raw.trim().toLowerCase();
    if (!q) return null;
    const id = Object.entries(extras.codes).find(([, c]) => c.barcode?.toLowerCase() === q || c.sku?.toLowerCase() === q)?.[0];
    return id ? products.find((p) => p.id === id && p.available) ?? null : null;
  };
  const shown = (() => {
    const q = query.trim().toLowerCase();
    if (q) return products.filter((p) => p.name.toLowerCase().includes(q) || extras.codes[p.id]?.sku?.toLowerCase() === q || extras.codes[p.id]?.barcode === q);
    if (category === "fav") {
      const top = products.filter((p) => favorites[p.id]).sort((a, b) => (favorites[b.id] ?? 0) - (favorites[a.id] ?? 0)).slice(0, 12);
      return top.length ? top : products.slice(0, 12);
    }
    return products.filter((p) => p.categoryId === category);
  })();

  const activeLines = check?.lines.filter((l) => l.status === "active") ?? [];
  const unsent = activeLines.filter((l) => !l.sentAt).length;
  const open = check?.status === "open";

  if (board.terminals.filter((t) => t.kind === "register" || t.kind === "handheld").length === 0)
    return (
      <div className="page narrow">
        <EmptyState title="Este local todavía no tiene caja"
          action={canManage ? (
            <Button loading={busy} onClick={() => run({ command: "terminal_save", venueId, name: "Caja 1", kind: "register" }, "Crear caja", () => { setBanner({ tone: "success", text: "Caja 1 creada." }); void refreshBoard(); })}>Crear «Caja 1»</Button>
          ) : undefined}>
          {canManage ? "Creá la primera caja para empezar a vender. Más cajas, comanderas e impresoras se agregan desde el panel de empresa." : "Pedile a gerencia que configure una terminal de caja."}
          {error && <span role="alert"> {error}</span>}
        </EmptyState>
      </div>
    );

  return (
    <div className={styles.shell}>
      {/* Columna 1: turno, mesas y cuentas abiertas */}
      <div className={styles.col}>
        <section className={styles.box} aria-labelledby="pos-turno">
          <h2 id="pos-turno">Turno</h2>
          <SelectField label="Caja" value={terminalId} onChange={(e) => writeStored(storageKey, e.target.value)}>
            {board.terminals.filter((t) => t.kind === "register" || t.kind === "handheld").map((t) => <option key={t.id} value={t.id}>{t.name}{t.session ? " · abierta" : ""}</option>)}
          </SelectField>
          {session ? (
            <>
              <p className="muted t-label">Abierto {formatClock(session.openedAt)} · jornada {session.businessDate}</p>
              {session.expectedCashMinor !== null && <p className="t-label">Efectivo esperado: <strong>{formatCrc(session.expectedCashMinor)}</strong></p>}
              {canCash && (
                <div className={styles.actions}>
                  <Button variant="secondary" size="sm" onClick={() => setDialog("cash")}>Efectivo</Button>
                  <Button variant="secondary" size="sm" onClick={async () => { const r = await run<SessionSummary>({ command: "session_report", sessionId: session.id }, "Informe"); if (r) { setReport(r); setDialog("report"); } }}>Informe X</Button>
                  <Button variant="danger" size="sm" onClick={() => { setError(null); setDialog("close"); }}>Cerrar turno</Button>
                </div>
              )}
            </>
          ) : (
            <>
              <Notice tone="warning" title="Caja cerrada">Podés tomar pedidos; para cobrar abrí un turno.</Notice>
              {canCash && <Button onClick={() => { setError(null); setDialog("open"); }}>Abrir turno</Button>}
            </>
          )}
          {!board.hasPin && <button type="button" className="link-button" onClick={() => setDialog("pin")}>Crear mi PIN de autorización</button>}
          <ClockButton venueId={venueId} />
        </section>

        {board.spots.length > 0 && (
          <section className={styles.box} aria-labelledby="pos-mesas">
            <h2 id="pos-mesas">Mesas</h2>
            <div className={styles.spots}>
              {board.spots.map((s) => (
                <button key={s.id} type="button" className={styles.spot} data-busy={s.checkId ? "true" : "false"}
                  aria-label={`${s.label}${s.checkId ? ", ocupada" : ", libre"}`}
                  onClick={() => (s.checkId ? refreshCheck(s.checkId) : openCheck("table", { spotId: s.id }))}>
                  {s.label}
                </button>
              ))}
            </div>
          </section>
        )}

        <section className={styles.box} aria-labelledby="pos-cuentas">
          <div className={styles.status}><h2 id="pos-cuentas">Cuentas abiertas</h2><span className="muted">{board.openChecks.length}</span></div>
          <div className={styles.actions}>
            <Button size="sm" onClick={() => openCheck("quick")}>Venta rápida</Button>
            <Button size="sm" variant="secondary" onClick={() => setDialog("name")}>Cuenta con nombre</Button>
          </div>
          <ul className={styles.list}>
            {board.openChecks.map((c) => (
              <li key={c.id}>
                <button type="button" className={styles.pick} aria-pressed={check?.id === c.id} onClick={() => refreshCheck(c.id)}>
                  <span>#{c.number} · {c.spotLabel ?? c.name ?? KIND_LABEL[c.kind]}{c.unsent ? ` · ${c.unsent} sin enviar` : ""}</span>
                  <strong>{formatCrc(c.totalMinor - c.paidMinor)}</strong>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Columna 2: catálogo */}
      <div className={styles.col}>
        <OfflineBar />
        {banner && <div aria-live="polite"><Notice tone={banner.tone} title={banner.tone === "danger" ? "No se pudo" : "Listo"} action={<Button size="sm" variant="quiet" onClick={() => setBanner(null)}>Entendido</Button>}>{banner.text}</Notice></div>}
        <section className={styles.box} aria-label="Productos">
          <input className={styles.search} type="search" placeholder="Buscar o escanear código" aria-label="Buscar producto o escanear código de barras" value={query} onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { const hit = byCode(query); if (hit) { e.preventDefault(); setQuery(""); void addProduct(hit.id, hit.priceMinor); } } }} />
          <nav className="chips" aria-label="Categorías">
            <button type="button" className="chip" aria-pressed={category === "fav" && !query} onClick={() => { setCategory("fav"); setQuery(""); }}><Star size={14} aria-hidden="true" /> Frecuentes</button>
            {board.catalog.map((c) => <button key={c.id} type="button" className="chip" aria-pressed={category === c.id && !query} onClick={() => { setCategory(c.id); setQuery(""); }}>{c.label}</button>)}
          </nav>
          <div className={styles.grid}>
            {shown.map((p) => (
              <button key={p.id} type="button" className={styles.product} disabled={!p.available || busy} onClick={() => addProduct(p.id, p.priceMinor)}
                aria-label={`Agregar ${p.name}${p.size ? ` ${p.size}` : ""}, ${formatCrc(p.priceMinor)}${p.available ? "" : ", agotado"}`}>
                <strong>{p.name}</strong>
                <span className="muted t-label">{p.size}</span>
                <span>{p.available ? formatCrc(p.priceMinor) : "Agotado"}</span>
              </button>
            ))}
          </div>
          {shown.length === 0 && <p className="muted">No hay productos que coincidan.</p>}
        </section>
      </div>

      {/* Columna 3: cuenta activa */}
      <div className={styles.col}>
        <section className={styles.box} aria-labelledby="pos-cuenta" aria-busy={busy}>
          {!check ? (
            <>
              <h2 id="pos-cuenta">Cuenta</h2>
              <p className="muted">Tocá un producto para empezar una venta rápida, o elegí una mesa o cuenta.</p>
            </>
          ) : (
            <>
              <div className={styles.status}>
                <h2 id="pos-cuenta">#{check.number} · {check.spotLabel ?? check.name ?? KIND_LABEL[check.kind]}</h2>
                <StatusBadge tone={check.status === "open" ? "warning" : check.status === "paid" ? "success" : "danger"}>
                  {check.status === "open" ? "Abierta" : check.status === "paid" ? "Pagada" : check.status === "merged" ? "Unida" : "Anulada"}
                </StatusBadge>
              </div>
              <ul className={styles.lines}>
                {check.lines.map((l) => (
                  <li key={l.id} className={styles.line} data-void={l.status === "voided"}>
                    <span>{l.quantity}×</span>
                    <span>
                      {l.name}
                      {l.modifiers.length > 0 && <span className={`${styles.lineMods} muted t-label`}>{l.modifiers.map((m) => m.name).join(", ")}</span>}
                      {l.note && <span className={`${styles.lineMods} muted t-label`}>Nota: {l.note}</span>}
                      {l.comp && <span className="muted"> · cortesía</span>}
                      {l.sentAt ? <span className="muted t-label"> · enviada</span> : <span className="muted t-label"> · sin enviar</span>}
                      {l.status === "voided" && l.voidReason && <span className="muted t-label"> · {l.voidReason}</span>}
                    </span>
                    <span>{formatCrc(l.grossMinor - l.discountMinor)}</span>
                    {open && l.status === "active" && (
                      <span className={styles.lineActions}>
                        <Button size="sm" variant="quiet" aria-label={`Una más de ${l.name}`} onClick={() => addProduct(l.productId, l.unitPriceMinor, { modifierIds: l.modifiers.map((m) => m.id), note: l.note ?? undefined })}><Plus size={16} aria-hidden="true" /></Button>
                        <Button size="sm" variant="quiet" onClick={() => { setReasonFor({ title: `Anular ${l.name}`, label: "Motivo de la anulación", build: (reason) => ({ command: "line_void", lineId: l.id, reason }) }); setDialog("reason"); }}>
                          <Minus size={16} aria-hidden="true" /> Anular
                        </Button>
                        {!l.comp && <Button size="sm" variant="quiet" onClick={() => { setReasonFor({ title: `Cortesía: ${l.name}`, label: "Motivo de la cortesía", build: (reason) => ({ command: "line_comp", lineId: l.id, reason }) }); setDialog("reason"); }}>Cortesía</Button>}
                        {check.lines.filter((x) => x.status === "active").length > 1 && (
                          <label className="row t-label">
                            <input type="checkbox" checked={!!selected[l.id]} onChange={(e) => setSelected((s) => { const n = { ...s }; if (e.target.checked) n[l.id] = l.quantity; else delete n[l.id]; return n; })} /> Mover
                          </label>
                        )}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              <dl className={styles.totals}>
                <dt>Subtotal</dt><dd>{formatCrc(check.subtotalMinor)}</dd>
                {check.lineDiscountMinor + check.discountMinor > 0 && <><dt>Descuentos y cortesías</dt><dd>−{formatCrc(check.lineDiscountMinor + check.discountMinor)}</dd></>}
                {check.serviceMinor > 0 && <><dt>Servicio {check.serviceRateBp / 100} %</dt><dd>{formatCrc(check.serviceMinor)}</dd></>}
                <dt>IVA incluido</dt><dd>{formatCrc(check.taxMinor)}</dd>
                <dt>Total</dt><dd><strong>{formatCrc(check.totalMinor)}</strong></dd>
                {check.paidMinor > 0 && <><dt>Pagado</dt><dd>{formatCrc(check.paidMinor)}</dd></>}
                {check.tipMinor > 0 && <><dt>Propinas</dt><dd>{formatCrc(check.tipMinor)}</dd></>}
                {check.refundedMinor > 0 && <><dt>Devuelto</dt><dd>{formatCrc(check.refundedMinor)}</dd></>}
                {open && <><dt>Saldo</dt><dd className={styles.due}>{formatCrc(check.dueMinor)}</dd></>}
              </dl>
              {check.tenders.length > 0 && (
                <ul className={styles.pending} aria-label="Cobros">
                  {check.tenders.map((t) => (
                    <li key={t.id}>
                      <span>{METHOD_LABEL[t.method]}{t.status === "voided" ? " (anulado)" : ""}{t.changeMinor ? ` · vuelto ${formatCrc(t.changeMinor)}` : ""}{t.refundedMinor ? ` · devuelto ${formatCrc(t.refundedMinor)}` : ""}</span>
                      <span className="row">
                        <strong>{formatCrc(t.amountMinor + t.tipMinor)}</strong>
                        {open && t.status === "captured" && canCash && <Button size="sm" variant="quiet" onClick={() => { setReasonFor({ title: "Anular cobro", label: "Motivo", build: (reason) => ({ command: "tender_void", tenderId: t.id, reason }) }); setDialog("reason"); }}>Anular</Button>}
                        {check.status === "paid" && t.status === "captured" && canCash && t.refundedMinor < t.amountMinor + t.tipMinor && <Button size="sm" variant="quiet" onClick={() => { setRefundTender(t.id); setDialog("refund"); }}>Devolver</Button>}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {open && (
                <div className={styles.actions}>
                  <Button variant="secondary" disabled={!unsent} onClick={() => run({ command: "check_send", checkId: check.id }, "Enviar", (r) => asCheck((r as { check: PosCheck }).check))}><Send size={16} aria-hidden="true" /> Enviar {unsent ? `(${unsent})` : ""}</Button>
                  {session ? (
                    <>
                      <Button disabled={check.dueMinor <= 0 || busy} onClick={quickCash}>Cobrar {formatCrc(check.dueMinor)} · efectivo exacto</Button>
                      <Button variant="secondary" disabled={check.dueMinor <= 0} onClick={() => { setError(null); setDialog("pay"); }}>Más medios de pago</Button>
                    </>
                  ) : <Button disabled>Abrí turno para cobrar</Button>}
                  <Button variant="secondary" size="sm" onClick={() => setDialog("discount")}>Descuento</Button>
                  {check.serviceRateBp > 0 && <Button variant="secondary" size="sm" onClick={() => run({ command: "check_service", checkId: check.id, waived: !check.serviceWaived }, check.serviceWaived ? "Cobrar servicio" : "Quitar servicio", asCheck)}>{check.serviceWaived ? "Cobrar servicio" : "Quitar servicio"}</Button>}
                  <Button variant="secondary" size="sm" disabled={Object.keys(selected).length === 0} onClick={() => setDialog("move")}>Mover a otra cuenta</Button>
                  <Button variant="secondary" size="sm" disabled={board.openChecks.length < 2} onClick={() => setDialog("merge")}>Unir con otra</Button>
                  <Button variant="danger" size="sm" disabled={check.paidMinor > 0} onClick={() => { setReasonFor({ title: `Anular cuenta #${check.number}`, label: "Motivo", build: (reason) => ({ command: "check_void", checkId: check.id, reason }) }); setDialog("reason"); }}>Anular cuenta</Button>
                </div>
              )}
              <div className={styles.actions}>
                <Link className={buttonClass({ variant: "quiet", size: "sm" })} href={`/staff/${venueId}/caja/recibo/${check.id}`} target="_blank"><Printer size={16} aria-hidden="true" /> Recibo</Link>
                <ThermalButtons check={check} venueName={board.venue.name} footer={board.settings.receipt_footer} stations={[...new Set(check.lines.filter((l) => l.status === "active").map((l) => l.station))]} />
                {check.status === "paid" && canCash && board.modules.invoicing && <Button size="sm" variant="quiet" onClick={() => setDialog("fiscal")}>Comprobante</Button>}
                <Button size="sm" variant="quiet" onClick={() => { setCheck(null); setSelected({}); }}>{open ? "Volver a las cuentas" : "Nueva venta"}</Button>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Hojas */}
      {check && <FiscalCheckSheet open={dialog === "fiscal"} checkId={check.id} checkNumber={check.number} onClose={() => setDialog(null)} />}
      <ModifierSheet open={modFor !== null} product={modFor} groups={modFor ? groupsFor(modFor.id) : []} busy={busy} onClose={() => setModFor(null)}
        onConfirm={(choice) => { const p = modFor; setModFor(null); if (p) void addProduct(p.id, p.priceMinor, choice); }} />
      {terminal && <OpenSessionSheet open={dialog === "open"} terminal={terminal.name} busy={busy} error={error} onClose={() => setDialog(null)}
        onOpen={(f) => run({ command: "session_open", terminalId: terminal.id, openingFloatMinor: f }, "Abrir turno", () => { setDialog(null); setBanner({ tone: "success", text: "Turno abierto." }); void refreshBoard(); })} />}
      {session && <CashMoveSheet open={dialog === "cash"} busy={busy} error={error} onClose={() => setDialog(null)}
        onMove={(kind, amountMinor, reason) => run({ command: "cash_move", sessionId: session.id, kind, amountMinor, reason }, kind === "cash_out" ? "Retiro de efectivo" : "Ingreso de efectivo", () => { setDialog(null); setBanner({ tone: "success", text: "Movimiento registrado." }); void refreshBoard(); })} />}
      {session && <CloseSessionSheet open={dialog === "close"} expectedMinor={session.expectedCashMinor} tolerance={board.settings.close_difference_tolerance_minor} busy={busy} error={error} onClose={() => setDialog(null)}
        onCloseSession={(counted, denominations, note) => run<SessionSummary>({ command: "session_close", sessionId: session.id, countedCashMinor: counted, denominations, note: note || undefined }, "Cerrar turno con diferencia", (r) => { setReport(r); setDialog("report"); void refreshBoard(); })} />}
      <Sheet open={dialog === "report" && !!report} onOpenChange={(n) => !n && setDialog(null)} cancel="Cerrar" title={report?.status === "closed" ? "Cierre de turno (Z)" : "Informe del turno (X)"}
        actions={<Button block variant="secondary" onClick={() => window.print()}><Printer size={16} aria-hidden="true" /> Imprimir</Button>}>
        {report && <SessionReport report={report} />}
      </Sheet>
      {check && <PaySheet open={dialog === "pay"} check={check} busy={busy} error={error} onClose={() => setDialog(null)}
        onPay={(tenders: DraftTender[]) => session && run<{ check: PosCheck }>({ command: "check_pay", checkId: check.id, sessionId: session.id, tenders, idempotencyKey: payKey.current }, "Cobrar",
          (r) => { payKey.current = newKey("pay"); setDialog(null); asCheck(r.check); paidBanner(r.check); })} />}
      <DiscountSheet open={dialog === "discount"} onClose={() => setDialog(null)} busy={busy} error={error}
        onApply={(kind, value, reason) => check && run({ command: "check_discount", checkId: check.id, kind, value, reason }, "Descuento mayor al permitido", (r) => { setDialog(null); asCheck(r); })} />
      <Sheet open={dialog === "move"} onOpenChange={(n) => !n && setDialog(null)} cancel="Cancelar" title="Mover productos" description="Pasan a una cuenta nueva o a otra cuenta abierta (dividir o transferir).">
        <div className="stack">
          <Button onClick={() => check && run<{ from: PosCheck; to: PosCheck }>({ command: "check_move_lines", fromCheckId: check.id, lines: Object.entries(selected).map(([lineId, quantity]) => ({ lineId, quantity })), idempotencyKey: newKey("mv") }, "Mover", (r) => { setSelected({}); setDialog(null); asCheck(r.to); })}>A una cuenta nueva</Button>
          {board.openChecks.filter((c) => c.id !== check?.id).map((c) => (
            <Button key={c.id} variant="secondary" onClick={() => check && run<{ from: PosCheck; to: PosCheck }>({ command: "check_move_lines", fromCheckId: check.id, toCheckId: c.id, lines: Object.entries(selected).map(([lineId, quantity]) => ({ lineId, quantity })), idempotencyKey: newKey("mv") }, "Mover", (r) => { setSelected({}); setDialog(null); asCheck(r.from); })}>
              A #{c.number} · {c.spotLabel ?? c.name ?? KIND_LABEL[c.kind]}
            </Button>
          ))}
        </div>
      </Sheet>
      <Sheet open={dialog === "merge"} onOpenChange={(n) => !n && setDialog(null)} cancel="Cancelar" title="Unir cuentas" description="Todos los productos de esta cuenta pasan a la elegida. Esta cuenta no debe tener cobros.">
        <div className="stack">
          {board.openChecks.filter((c) => c.id !== check?.id).map((c) => (
            <Button key={c.id} variant="secondary" onClick={() => check && run({ command: "check_merge", fromCheckId: check.id, toCheckId: c.id }, "Unir", (r) => { setDialog(null); asCheck(r); })}>
              Unir con #{c.number} · {c.spotLabel ?? c.name ?? KIND_LABEL[c.kind]}
            </Button>
          ))}
        </div>
      </Sheet>
      <NameSheet open={dialog === "name"} onClose={() => setDialog(null)} onOpen={(name) => { setDialog(null); void openCheck("tab", { name, service: true }); }} />
      <ReasonSheet open={dialog === "reason" && !!reasonFor} title={reasonFor?.title ?? ""} label={reasonFor?.label ?? "Motivo"} busy={busy} error={error} onClose={() => { setDialog(null); setReasonFor(null); }}
        onSubmit={(reason) => reasonFor && run(reasonFor.build(reason), reasonFor.title, (r) => { setDialog(null); setReasonFor(null); asCheck(r); })} />
      <RefundSheet open={dialog === "refund"} busy={busy} error={error} onClose={() => setDialog(null)}
        onRefund={(amountMinor, reason) => refundTender && run<{ check: PosCheck }>({ command: "refund", tenderId: refundTender, amountMinor, reason, sessionId: session?.id, idempotencyKey: newKey("rf") }, "Devolución", (r) => { setDialog(null); asCheck(r.check); setBanner({ tone: "success", text: "Devolución registrada." }); })} />
      <PinSheet open={dialog === "pin"} busy={busy} error={error} onClose={() => setDialog(null)} onSave={(pin) => run({ command: "pin_set", pin }, "PIN", () => { setDialog(null); setBanner({ tone: "success", text: "PIN guardado." }); void refreshBoard(); })} />
      <ApprovalSheet open={!!approval} action={approval?.label ?? ""} staff={board.staff} error={approvalError} onCancel={() => { setApproval(null); setApprovalError(null); }} onApprove={approve} />
    </div>
  );
}

function DiscountSheet({ open, busy, error, onClose, onApply }: { open: boolean; busy: boolean; error: string | null; onClose: () => void; onApply: (kind: "percent" | "amount" | null, value: number | undefined, reason: string | undefined) => void }) {
  const [kind, setKind] = useState<"percent" | "amount">("percent");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const parsed = kind === "percent" ? (/^\d{1,3}(\.\d{1,2})?$/.test(value) ? Math.round(Number(value) * 100) : null) : parseColones(value);
  return (
    <Sheet open={open} onOpenChange={(n) => !n && onClose()} cancel="Cancelar" title="Descuento de la cuenta" description="Por encima del tope del local necesita autorización de gerencia."
      actions={<div className="stack" style={{ width: "100%" }}>
        <Button block loading={busy} disabled={!parsed || parsed <= 0 || (kind === "percent" && parsed > 10000) || reason.trim().length < 2} onClick={() => parsed && onApply(kind, parsed, reason.trim())}>Aplicar</Button>
        <Button block variant="quiet" onClick={() => onApply(null, undefined, undefined)}>Quitar descuento</Button>
      </div>}>
      <div className="stack">
        {error && <Notice tone="danger" title="No se aplicó">{error}</Notice>}
        <div className={styles.methods} role="group" aria-label="Tipo de descuento">
          <button type="button" className={styles.pick} aria-pressed={kind === "percent"} onClick={() => setKind("percent")}>Porcentaje</button>
          <button type="button" className={styles.pick} aria-pressed={kind === "amount"} onClick={() => setKind("amount")}>Monto (₡)</button>
        </div>
        <TextField label={kind === "percent" ? "Porcentaje" : "Monto (₡)"} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
        <TextField label="Motivo" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
      </div>
    </Sheet>
  );
}

function ReasonSheet({ open, title, label, busy, error, onClose, onSubmit }: { open: boolean; title: string; label: string; busy: boolean; error: string | null; onClose: () => void; onSubmit: (reason: string) => void }) {
  const [reason, setReason] = useState("");
  return (
    <Sheet open={open} onOpenChange={(n) => { if (!n) { setReason(""); onClose(); } }} cancel="Cancelar" title={title}
      actions={<Button block loading={busy} disabled={reason.trim().length < 2} onClick={() => { onSubmit(reason.trim()); setReason(""); }}>Confirmar</Button>}>
      <div className="stack">
        {error && <Notice tone="danger" title="No se pudo">{error}</Notice>}
        <TextField label={label} value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} autoFocus />
      </div>
    </Sheet>
  );
}

function NameSheet({ open, onClose, onOpen }: { open: boolean; onClose: () => void; onOpen: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <Sheet open={open} onOpenChange={(n) => !n && onClose()} cancel="Cancelar" title="Cuenta con nombre" description="Para una pestaña que se paga al final (incluye servicio)."
      actions={<Button block disabled={name.trim().length < 1} onClick={() => { onOpen(name.trim()); setName(""); }}>Abrir cuenta</Button>}>
      <TextField label="Nombre" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoFocus />
    </Sheet>
  );
}

function RefundSheet({ open, busy, error, onClose, onRefund }: { open: boolean; busy: boolean; error: string | null; onClose: () => void; onRefund: (amountMinor: number, reason: string) => void }) {
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const minor = parseColones(value);
  return (
    <Sheet open={open} onOpenChange={(n) => !n && onClose()} cancel="Cancelar" title="Devolución" description="Se devuelve por el mismo medio del cobro. Necesita autorización de gerencia."
      actions={<Button block loading={busy} disabled={!minor || reason.trim().length < 3} onClick={() => minor && onRefund(minor, reason.trim())}>Registrar devolución</Button>}>
      <div className="stack">
        {error && <Notice tone="danger" title="No se registró">{error}</Notice>}
        <TextField label="Monto (₡)" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
        <TextField label="Motivo" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
      </div>
    </Sheet>
  );
}

function PinSheet({ open, busy, error, onClose, onSave }: { open: boolean; busy: boolean; error: string | null; onClose: () => void; onSave: (pin: string) => void }) {
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  return (
    <Sheet open={open} onOpenChange={(n) => !n && onClose()} cancel="Cancelar" title="Mi PIN de autorización" description="Sirve para autorizar en una caja compartida. No lo compartas."
      actions={<Button block loading={busy} disabled={!/^\d{4,8}$/.test(pin) || pin !== again} onClick={() => onSave(pin)}>Guardar PIN</Button>}>
      <div className="stack">
        {error && <Notice tone="danger" title="No se guardó">{error}</Notice>}
        <TextField label="PIN (4 a 8 cifras)" type="password" inputMode="numeric" autoComplete="new-password" maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
        <TextField label="Repetí el PIN" type="password" inputMode="numeric" autoComplete="new-password" maxLength={8} value={again} onChange={(e) => setAgain(e.target.value.replace(/\D/g, ""))} />
      </div>
    </Sheet>
  );
}
