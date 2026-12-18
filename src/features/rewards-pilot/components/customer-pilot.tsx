"use client";
import { Coffee, Gift, Sparkles, Ticket, Utensils, Wine } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { formatCrc, formatDayShort } from "@/lib/format";
import { Meter, Note, Sheet } from "@/features/social-ui/ui";
import "@/features/social-ui/social-ui.css";
import "./rewards-pilot.css";
import { CATEGORY_LABEL, DEFAULT_CONFIG, PILOT_REWARDS, PILOT_VENUES } from "../catalog";
import { createDemoWorld, DEMO_CUSTOMER, type DemoWorld } from "../demo-world";
import { ERROR_TEXT, pts, redeemText } from "../messages";
import type { PoolMode, Reward, RewardCategory } from "../types";

const ICON = { food: Utensils, drink_na: Coffee, experience: Ticket } as const;
type Filter = "all" | RewardCategory | "return";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "Todo" },
  { id: "food", label: CATEGORY_LABEL.food },
  { id: "drink_na", label: CATEGORY_LABEL.drink_na },
  { id: "experience", label: CATEGORY_LABEL.experience },
  { id: "return", label: "Para volver" },
];
const AMOUNTS = [600_000, 1_000_000, 1_500_000];
const GAPS = [0, 5, 12, 30];
type Notice = { tone: "neutral" | "ok" | "danger" | "warn"; text: string } | null;

const venueName = (id: string) => PILOT_VENUES.find((v) => v.id === id)?.name ?? id;
const rewardName = (id: string) => PILOT_REWARDS.find((r) => r.id === id)?.name ?? id;

/** Prototipo navegable del cliente. Usa el motor del piloto en memoria del navegador con datos ficticios: no guarda nada ni cobra. */
export function CustomerPilot() {
  const [w, setWorld] = useState<DemoWorld | null>(null);
  const [mode, setMode] = useState<PoolMode>("shared");
  const [, setRev] = useState(0);
  const [where, setWhere] = useState(PILOT_VENUES[0].id);
  const [filter, setFilter] = useState<Filter>("all");
  const [buyVenue, setBuyVenue] = useState(PILOT_VENUES[0].id);
  const [amount, setAmount] = useState(AMOUNTS[1]);
  const [gap, setGap] = useState(GAPS[0]);
  const [confirm, setConfirm] = useState<Reward | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [proof, setProof] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(() => setRev((n) => n + 1), []);

  useEffect(() => {
    let alive = true;
    createDemoWorld(mode).then((made) => {
      if (!alive) return;
      setWorld(made);
      setNotice(null);
      setProof([]);
      refresh();
    });
    return () => {
      alive = false;
    };
  }, [mode, refresh]);

  if (!w) return <div className="sx-note" role="status">Preparando datos de ejemplo…</div>;
  const { ledger } = w;
  const now = w.now;
  const byIssuer = ledger.balanceByIssuer(DEMO_CUSTOMER, now);
  const total = ledger.balance(DEMO_CUSTOMER, undefined, now);
  const here = ledger.balance(DEMO_CUSTOMER, where, now);
  const expiry = ledger.nextExpiry(DEMO_CUSTOMER, now);
  const vouchers = ledger.vouchersOf(DEMO_CUSTOMER).reverse();
  const lastEarn = [...ledger.history(DEMO_CUSTOMER)].reverse().find((e) => e.kind === "earn");
  const daysSince = lastEarn ? Math.floor((now.getTime() - lastEarn.at) / 86_400_000) : null;
  const cfg = DEFAULT_CONFIG;

  const rewards = PILOT_REWARDS.filter((r) => (filter === "all" ? true : filter === "return" ? r.returnOnly : r.category === filter));
  const nextTarget = PILOT_REWARDS.filter((r) => !r.venueIds || r.venueIds.includes(where)).map((r) => r.pointsCost).filter((c) => c > here).sort((a, b) => a - b)[0];

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
      refresh();
    }
  }

  const buy = () =>
    run(async () => {
      const r = await w.purchase(buyVenue, amount, gap);
      setNotice(r.ok ? { tone: "ok", text: `Compra de ${formatCrc(amount)} en ${venueName(buyVenue)}: ganaste ${pts(r.basePoints)}${r.bonusPoints ? ` y ${pts(r.bonusPoints)} extra por volver` : ""}.` } : { tone: "danger", text: ERROR_TEXT[r.code] });
    });

  const redeem = (reward: Reward) =>
    run(async () => {
      const r = await w.redeem(where, reward.id);
      setConfirm(null);
      setNotice(r.ok ? { tone: "ok", text: `Listo: canjeaste ${reward.name} por ${pts(r.pointsSpent)}. Tu cupón ${r.voucher.code} está en «Tus cupones».` } : { tone: "danger", text: ERROR_TEXT[r.code] });
    });

  const voucherAction = (id: string, venueId: string, kind: "use" | "cancel") =>
    run(async () => {
      const r = kind === "use" ? await w.ledger.useVoucher({ voucherId: id, venueId }) : await w.ledger.cancelVoucher({ voucherId: id, venueId });
      setNotice(r.ok ? { tone: "ok", text: kind === "use" ? "La barra marcó el cupón como usado." : `Cupón anulado: recuperaste ${pts(r.restoredPoints ?? 0)}.` } : { tone: "danger", text: ERROR_TEXT[r.code] });
    });

  const affordable = PILOT_REWARDS.filter((r) => r.active && r.pointsCost <= here && (!r.venueIds || r.venueIds.includes(where)));
  const top = [...affordable].sort((a, b) => b.pointsCost - a.pointsCost)[0];
  const cheap = [...affordable].sort((a, b) => a.pointsCost - b.pointsCost)[0];
  const addProof = (line: string) => setProof((p) => [line, ...p].slice(0, 6));

  return (
    <div className="sx-stack">
      <div className="rp-banner" role="note">
        <Sparkles size={18} aria-hidden="true" style={{ flex: "none", marginTop: 2 }} />
        <span>Prototipo con datos ficticios. No guarda nada, no cobra y no usa tu cuenta. Los puntos y cupones viven solo en esta pantalla; al recargar se reinician.</span>
      </div>

      <section className="sx-stack sx-tight" aria-labelledby="rp-mode">
        <h2 id="rp-mode" className="sx-h">¿Cómo funcionan tus puntos?</h2>
        <div className="rp-seg" role="group" aria-label="Regla del programa">
          <button type="button" className="sx-chip" aria-pressed={mode === "venue"} onClick={() => setMode("venue")}>Puntos por local</button>
          <button type="button" className="sx-chip" aria-pressed={mode === "shared"} onClick={() => setMode("shared")}>Puntos compartidos</button>
        </div>
        <p className="sx-muted sx-sm" style={{ margin: 0 }}>
          {mode === "venue" ? "Los puntos que ganás en un bar se canjean solo en ese bar." : "Ganás y canjeás en cualquier bar del piloto. Cada bar le reconoce al otro el costo del canje; vos no ves ni pagás eso."}
          {" "}Cambiar de regla reinicia la demostración con el mismo historial de tres compras.
        </p>
      </section>

      <section className="sx-stack sx-tight" aria-labelledby="rp-earn">
        <h2 id="rp-earn" className="sx-h">Cómo ganás</h2>
        <div className="sx-card sx-stack sx-tight">
          <ol className="rp-steps">
            <li>Pagás tu pedido en la app: <strong>{cfg.earnPercent} %</strong> de lo que pagás en efectivo se vuelve puntos (₡1 pagado = {cfg.earnPercent / 100} puntos).</li>
            <li>Si volvés dentro de <strong>{cfg.returnWindowDays} días</strong>, ganás <strong>{cfg.returnBonusPercent} % más</strong>. Dos compras el mismo día no cuentan como volver.</li>
            <li>Los puntos duran <strong>{cfg.pointsValidDays} días</strong>. Una devolución parcial descuenta puntos en proporción.</li>
            <li>Solo ganan las cuentas con perfil; un invitado no acumula.</li>
          </ol>
        </div>
        <div className="sx-card sx-stack sx-tight">
          <strong>Probá una compra</strong>
          <div className="sx-field"><span id="rp-bar-l">Bar</span>
            <div className="rp-seg" role="group" aria-labelledby="rp-bar-l">
              {PILOT_VENUES.map((v) => <button key={v.id} type="button" className="sx-chip" aria-pressed={buyVenue === v.id} onClick={() => setBuyVenue(v.id)}>{v.name}</button>)}
            </div>
          </div>
          <div className="sx-field"><span id="rp-amt-l">Pagaste</span>
            <div className="rp-seg" role="group" aria-labelledby="rp-amt-l">
              {AMOUNTS.map((a) => <button key={a} type="button" className="sx-chip" aria-pressed={amount === a} onClick={() => setAmount(a)}>{formatCrc(a)}</button>)}
            </div>
          </div>
          <div className="sx-field"><span id="rp-gap-l">Días que pasan antes de esta compra{daysSince !== null ? ` (tu última fue hace ${daysSince})` : ""}</span>
            <div className="rp-seg" role="group" aria-labelledby="rp-gap-l">
              {GAPS.map((g) => <button key={g} type="button" className="sx-chip" aria-pressed={gap === g} onClick={() => setGap(g)}>{g === 0 ? "Ninguno" : `+${g} días`}</button>)}
            </div>
          </div>
          <button type="button" className="sx-btn" onClick={buy} disabled={busy}><Gift size={18} aria-hidden="true" /> Registrar compra</button>
        </div>
      </section>

      {notice ? <Note tone={notice.tone}>{notice.text}</Note> : null}

      <section className="sx-stack sx-tight" aria-labelledby="rp-bal">
        <h2 id="rp-bal" className="sx-h">Tus puntos</h2>
        <div className="sx-card sx-stack sx-tight">
          <div className="sx-row sx-wrap" style={{ justifyContent: "space-between" }}>
            <div><span className="sx-muted sx-sm">{mode === "shared" ? "Disponibles en todos los bares" : "Ganados en total"}</span><div className="rp-big">{pts(total)}</div></div>
            <span className="sx-pill">{mode === "shared" ? "Compartidos" : "Por local"}</span>
          </div>
          <ul className="sx-list">
            {PILOT_VENUES.map((v) => (
              <li key={v.id} className="sx-row sx-wrap" style={{ justifyContent: "space-between" }}>
                <span>{v.name}</span>
                <span><strong>{pts(byIssuer[v.id] ?? 0)}</strong> <span className="sx-muted sx-xs">{mode === "venue" ? "solo aquí" : "ganados aquí, se canjean en todos"}</span></span>
              </li>
            ))}
          </ul>
          {expiry ? <span className="sx-muted sx-xs">Próximo vencimiento: {pts(expiry.points)} el {formatDayShort(expiry.at)}. Se gastan primero los que vencen antes.</span> : null}
        </div>
      </section>

      <section className="sx-stack sx-tight" aria-labelledby="rp-cat">
        <h2 id="rp-cat" className="sx-h">Recompensas</h2>
        <p className="sx-muted sx-sm" style={{ margin: 0 }}>Comida, bebidas sin alcohol y experiencias. Ninguna recompensa incluye alcohol.</p>
        <div className="sx-field"><span id="rp-where-l">¿Dónde estás?</span>
          <div className="rp-seg" role="group" aria-labelledby="rp-where-l">
            {PILOT_VENUES.map((v) => <button key={v.id} type="button" className="sx-chip" aria-pressed={where === v.id} onClick={() => setWhere(v.id)}>{v.name}</button>)}
          </div>
        </div>
        <div className="sx-row sx-wrap"><strong>Podés usar aquí: {pts(here)}</strong>{nextTarget ? <span className="sx-muted sx-sm">· próxima recompensa a {pts(nextTarget)}</span> : null}</div>
        {nextTarget ? <Meter value={here} max={nextTarget} label="Progreso a la próxima recompensa en este bar" /> : null}
        <div className="rp-seg" role="group" aria-label="Filtrar recompensas">
          {FILTERS.map((f) => <button key={f.id} type="button" className="sx-chip" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>)}
        </div>
        <ul className="sx-list">
          {rewards.map((r) => {
            const Icon = r.category === "drink_na" ? Wine : ICON[r.category];
            const unavailable = r.venueIds && !r.venueIds.includes(where);
            const missing = r.pointsCost - here;
            const locked = Boolean(unavailable) || missing > 0;
            return (
              <li key={r.id} className="rp-reward" data-locked={locked}>
                <div className="sx-row" style={{ alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
                  <div className="sx-row" style={{ alignItems: "flex-start", gap: 10 }}>
                    <Icon size={20} aria-hidden="true" style={{ flex: "none", marginTop: 2 }} />
                    <div><h3>{r.name}</h3><span className="sx-muted sx-sm">{r.description}</span></div>
                  </div>
                  <span className="rp-cost">{pts(r.pointsCost)}</span>
                </div>
                <div className="sx-row sx-wrap">
                  <span className="sx-pill">{CATEGORY_LABEL[r.category]}</span>
                  {r.category === "drink_na" ? <span className="sx-pill sx-pill-ok">Sin alcohol</span> : null}
                  {r.returnOnly ? <span className="sx-pill sx-pill-accent">Para tu próxima visita · vale {r.voucherValidDays} días</span> : <span className="sx-pill">Vale {r.voucherValidDays} días</span>}
                </div>
                {unavailable ? <span className="sx-muted sx-sm">Solo en {venueName(r.venueIds![0])}. Cambiá de bar arriba para verla disponible.</span> : null}
                {!unavailable && missing > 0 ? <span className="sx-muted sx-sm">Te faltan {pts(missing)}{mode === "venue" && total >= r.pointsCost ? ". Tenés puntos en otros bares, pero acá no se pueden usar." : "."}</span> : null}
                <button type="button" className="sx-btn" disabled={locked || busy} onClick={() => setConfirm(r)}>Canjear</button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="sx-stack sx-tight" aria-labelledby="rp-vch">
        <h2 id="rp-vch" className="sx-h">Tus cupones</h2>
        {vouchers.length === 0 ? <div className="sx-card sx-muted sx-sm">Todavía no canjeaste nada. Canjeá una recompensa y su cupón aparece acá.</div> : (
          <ul className="sx-list">
            {vouchers.map((v) => (
              <li key={v.id} className="sx-card sx-stack sx-tight">
                <div className="sx-row sx-wrap" style={{ justifyContent: "space-between" }}>
                  <strong>{rewardName(v.rewardId)}</strong>
                  <span className={v.status === "active" ? "sx-pill sx-pill-accent" : v.status === "used" ? "sx-pill sx-pill-ok" : "sx-pill sx-pill-warn"}>{{ active: "Activo", used: "Usado", expired: "Vencido", canceled: "Anulado" }[v.status]}</span>
                </div>
                <div className="rp-code" aria-label={`Código del cupón ${v.code}`}>{v.code}</div>
                <span className="sx-muted sx-sm">Para usar en {venueName(v.venueId)}. Disponible desde el {formatDayShort(v.usableFrom)} y vale hasta el {formatDayShort(v.expiresAt)}. El código no lleva datos personales ni de pago.</span>
                {v.status === "active" ? (
                  <div className="sx-row sx-wrap">
                    <button type="button" className="sx-btn sx-btn-ghost" disabled={busy} onClick={() => voucherAction(v.id, v.venueId, "use")}>Simular: la barra lo usa</button>
                    <button type="button" className="sx-btn sx-btn-ghost" disabled={busy} onClick={() => voucherAction(v.id, v.venueId, "cancel")}>Anular y recuperar puntos</button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="sx-stack sx-tight" aria-labelledby="rp-edge">
        <h2 id="rp-edge" className="sx-h">Casos límite (para el equipo)</h2>
        <p className="sx-muted sx-sm" style={{ margin: 0 }}>Cada botón ejecuta el caso contra el mismo motor que las pruebas automáticas. El resultado queda escrito abajo.</p>
        <div className="sx-row sx-wrap">
          <button type="button" className="sx-btn sx-btn-ghost" disabled={busy || !w.lastOrder()} onClick={() => run(async () => { const r = await w.duplicateLast(); addProof(r?.ok ? `Evento duplicado: ${r.replayed ? "se reconoció como repetido" : "se abonó"}${"duplicateOrder" in r && r.duplicateOrder ? " (pedido ya abonado)" : ""}. Tu saldo no cambió: ${pts(ledger.balance(DEMO_CUSTOMER, undefined, w.now))}.` : "Primero registrá una compra."); })}>Reenviar el último pedido</button>
          <button type="button" className="sx-btn sx-btn-ghost" disabled={busy || !w.lastOrder()} onClick={() => run(async () => { const r = await w.refundLast(30); addProof(r?.ok ? `Devolución parcial del 30 %: se descontaron ${pts(r.reversedPoints)}${r.unrecoveredPoints ? ` y ${pts(r.unrecoveredPoints)} ya estaban gastados` : ""}.` : r ? ERROR_TEXT[r.code] : "Primero registrá una compra."); })}>Devolver el 30 % del último pedido</button>
          <button type="button" className="sx-btn sx-btn-ghost" disabled={busy || !top} onClick={() => run(async () => { if (!top) return; const [a, b] = await w.redeemTwice(where, top.id); addProof(`Dos canjes al mismo tiempo de ${top.name} con ${pts(here)}: ${redeemText(a, "intento A")} ${redeemText(b, "intento B")}`); })}>Dos canjes a la vez</button>
          <button type="button" className="sx-btn sx-btn-ghost" disabled={busy || !cheap} onClick={() => run(async () => { if (!cheap) return; const [a, b] = await w.redeemRetry(where, cheap.id); addProof(`Reintento por timeout de ${cheap.name}: ${redeemText(a, "primer envío")} ${redeemText(b, "reintento")}`); })}>Reintentar un canje</button>
        </div>
        {!top ? <span className="sx-muted sx-xs">Para los canjes necesitás saldo en el bar elegido: registrá una compra.</span> : null}
        <ul className="rp-proof" role="log" aria-live="polite" aria-label="Resultados de los casos límite">{proof.map((p, i) => <li key={`${i}-${p.slice(0, 12)}`}>{p}</li>)}</ul>
      </section>

      <section className="sx-stack sx-tight" aria-labelledby="rp-hist">
        <h2 id="rp-hist" className="sx-h">Movimientos</h2>
        <ul className="sx-list">
          {[...ledger.history(DEMO_CUSTOMER)].reverse().slice(0, 10).map((e) => (
            <li key={e.seq} className="sx-row sx-wrap" style={{ justifyContent: "space-between" }}>
              <span>{{ earn: "Ganaste", reversal: "Devolución", expire: "Vencieron", redeem: "Canje", restore: "Puntos devueltos" }[e.kind]} · {venueName(e.venueId)}</span>
              <span><strong>{e.points > 0 ? "+" : ""}{pts(e.points)}</strong> <span className="sx-muted sx-xs">{formatDayShort(e.at)}</span></span>
            </li>
          ))}
        </ul>
      </section>

      <p className="sx-muted sx-sm"><Link href="/recompensas/dueno">Ver el tablero del dueño</Link> · el contrato con Backend sigue pendiente (docs/negocio/recompensas-piloto.md).</p>

      <Sheet open={confirm !== null} onClose={() => setConfirm(null)} title="Confirmar canje">
        {confirm ? (
          <div className="sx-stack">
            <div>
              <strong>{confirm.name}</strong>
              <p className="sx-muted sx-sm" style={{ margin: "4px 0 0" }}>{confirm.description}</p>
            </div>
            <div className="sx-note">Se descuentan <strong>{pts(confirm.pointsCost)}</strong> de tu saldo en {venueName(where)} ({pts(here)}). Quedan {pts(here - confirm.pointsCost)}. Tu cupón vale {confirm.voucherValidDays} días{confirm.returnOnly ? " y se usa desde tu próxima visita" : ""}.</div>
            <button type="button" className="sx-btn sx-btn-lg" disabled={busy} onClick={() => redeem(confirm)}>Confirmar canje</button>
            <button type="button" className="sx-btn sx-btn-ghost" onClick={() => setConfirm(null)}>Cancelar</button>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}
