"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import { formatCrc, formatNumber } from "@/lib/format";
import { Note } from "@/features/social-ui/ui";
import "@/features/social-ui/social-ui.css";
import "./rewards-pilot.css";
import { breakEven, costPerOrderMinor, programReturn, withEarnPercent, type BreakEvenInput } from "../economics";
import type { OwnerData } from "../owner-data";
import type { PoolMode } from "../types";

const pct = (n: number, d = 1) => `${n.toLocaleString("es-CR", { maximumFractionDigits: d, minimumFractionDigits: d })} %`;
const dec = (n: number) => n.toLocaleString("es-CR", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const crc0 = (minor: number) => formatCrc(minor);
const LABEL: Record<PoolMode, string> = { venue: "Puntos por local", shared: "Puntos compartidos" };

/** Tablero del dueño del piloto. Los números salen del libro con clientes ficticios; los controles solo mueven supuestos propios. */
export function OwnerPilot({ data }: { data: OwnerData }) {
  const [margin, setMargin] = useState(Math.round(data.assumptions.contributionMargin * 100));
  const [earn, setEarn] = useState(data.earnPercent);
  const [fixedVenue, setFixedVenue] = useState(Math.round(data.assumptions.fixedPerVenueMonthMinor / 100));
  const [extra, setExtra] = useState(2);
  const nameOf = (id: string) => data.venues.find((v) => v.id === id)?.name ?? id;

  const rows = useMemo(() => {
    const out = {} as Record<PoolMode, { cost: number; input: BreakEvenInput; be: ReturnType<typeof breakEven> }>;
    for (const mode of ["venue", "shared"] as const) {
      const m = data.modes[mode];
      const cost = costPerOrderMinor(withEarnPercent(m.costModel, data.earnPercent, earn));
      const fixed = data.horizonMonths * (data.venues.length * fixedVenue * 100 + (mode === "shared" ? data.assumptions.sharedExtraFixedMonthMinor : 0));
      const input: BreakEvenInput = { ticketMinor: data.avgTicketMinor, contributionMargin: margin / 100, costPerOrderMinor: cost, baselineVisits: m.ordersPerCustomer, members: m.customers, fixedCostMinor: fixed };
      out[mode] = { cost, input, be: breakEven(input) };
    }
    return out;
  }, [data, margin, earn, fixedVenue]);

  const v = data.modes.venue;
  const s = data.modes.shared;
  const verdict = (mode: PoolMode) => {
    const be = rows[mode].be;
    return be.viable ? `${dec(be.extraVisitsPerMember)} visitas más por miembro en ${data.horizonMonths} meses (${pct(be.upliftPct)} más que las ${dec(data.modes[mode].ordersPerCustomer)} de base)` : "No se paga: el costo del programa se come el margen de cada visita";
  };

  return (
    <div className="sx-stack">
      <div className="rp-banner" role="note">
        <Sparkles size={18} aria-hidden="true" style={{ flex: "none", marginTop: 2 }} />
        <span>Datos ficticios: {formatNumber(v.customers)} clientes inventados, 3 bares inventados, {data.horizonMonths} meses. Los costos y márgenes son supuestos del escenario (editables abajo), no resultados medidos de ningún local.</span>
      </div>

      <section className="sx-stack sx-tight" aria-labelledby="od-verdict">
        <h2 id="od-verdict" className="sx-h">¿Cuántas visitas extra hacen rentable el programa?</h2>
        <div className="rp-grid2">
          {(["venue", "shared"] as const).map((mode) => (
            <div key={mode} className="sx-card sx-stack sx-tight">
              <span className="sx-pill sx-pill-accent" style={{ width: "fit-content" }}>{LABEL[mode]}</span>
              <div className="rp-big">{rows[mode].be.viable ? `${dec(rows[mode].be.extraVisitsPerMember)} visitas` : "No rentable"}</div>
              <span className="sx-sm">{verdict(mode)}.</span>
              {rows[mode].be.viable ? <span className="sx-muted sx-xs">Equivale a {formatNumber(Math.round(rows[mode].be.extraVisitsTotal))} visitas en toda la cohorte. Cada visita extra deja {crc0(rows[mode].be.netMarginPerExtraVisitMinor)} después del costo de la recompensa.</span> : null}
            </div>
          ))}
        </div>
      </section>

      <section className="sx-stack sx-tight" aria-labelledby="od-who">
        <h2 id="od-who" className="sx-h">¿Quién financia un canje?</h2>
        <div className="sx-card sx-stack sx-tight">
          <p style={{ margin: 0 }}><strong>Ejemplo:</strong> una persona gana {formatNumber(data.cross.points)} puntos en {nameOf("v-norte")} y los canjea por una {data.cross.rewardName.toLowerCase()} en {nameOf("v-sur")}.</p>
          <div className="rp-tablewrap">
            <table className="rp-table">
              <caption className="sx-vh">Quién paga una {data.cross.rewardName} canjeada en otro bar</caption>
              <thead><tr><th scope="col">Regla</th><th scope="col">Paga el bar donde ganó</th><th scope="col">Entrega y soporta el costo</th><th scope="col">Costo neto del bar que entrega</th></tr></thead>
              <tbody>
                <tr><th scope="row">Por local</th><td colSpan={3} style={{ textAlign: "left" }}>No se puede: los puntos solo valen donde se ganaron. Si se canjea en el mismo bar, ese bar paga su propio costo de {crc0(data.cross.costMinor)}.</td></tr>
                <tr><th scope="row">Compartido</th><td>{crc0(data.cross.settlementMinor)} ({pct(data.settlementRatio * 100, 0)} del valor)</td><td>{crc0(data.cross.costMinor)}</td><td>{data.cross.receiverNetMinor <= 0 ? `Gana ${crc0(-data.cross.receiverNetMinor)}` : `Pierde ${crc0(data.cross.receiverNetMinor)}`}</td></tr>
              </tbody>
            </table>
          </div>
          <p className="sx-muted sx-sm" style={{ margin: 0 }}>El traspaso es un porcentaje fijo del valor del punto, no el costo de cada producto: así ningún bar tiene que revelar sus costos a los otros. Si un patrocinador o Onza financian una parte, ellos pagan el costo completo de esa parte y no hay traspaso entre bares. Onza no cobra comisión por acumular ni canjear.</p>
        </div>
        <div className="sx-card sx-stack sx-tight">
          <strong>Si un patrocinador financia el bono de regreso</strong>
          <span className="sx-sm">{data.sponsored.sponsorName}: por pedido, el patrocinador paga {crc0(data.sponsored.sponsorCostPerOrderMinor)} y los bares {crc0(data.sponsored.venueCostPerOrderMinor)} (costo total {crc0(data.sponsored.totalCostPerOrderMinor)}). Es el mismo costo; cambia quién lo absorbe.</span>
        </div>
      </section>

      <section className="sx-stack sx-tight" aria-labelledby="od-cmp">
        <h2 id="od-cmp" className="sx-h">Por local frente a compartido (mismos clientes, mismas visitas)</h2>
        <div className="rp-tablewrap">
          <table className="rp-table">
            <caption className="sx-vh">Comparación entre puntos por local y puntos compartidos</caption>
            <thead><tr><th scope="col">Medida</th><th scope="col">Por local</th><th scope="col">Compartido</th></tr></thead>
            <tbody>
              <Row label="Puntos emitidos" a={formatNumber(v.issuedPoints)} b={formatNumber(s.issuedPoints)} />
              <Row label="  de ellos, bono de regreso" a={formatNumber(v.bonusPoints)} b={formatNumber(s.bonusPoints)} />
              <Row label="Parte emitida que se canjeó" a={pct(v.redeemedShare * 100)} b={pct(s.redeemedShare * 100)} />
              <Row label="Fuga (puntos vencidos sin canjear)" a={pct(v.breakage * 100)} b={pct(s.breakage * 100)} />
              <Row label="Clientes que canjearon" a={`${formatNumber(v.redeemers)} de ${formatNumber(v.customers)}`} b={`${formatNumber(s.redeemers)} de ${formatNumber(s.customers)}`} />
              <Row label="Cupones usados en una visita posterior" a={formatNumber(v.returnVoucherVisits)} b={formatNumber(s.returnVoucherVisits)} />
              <Row label="Cupones usados / vencidos sin usar" a={`${v.vouchers.used} / ${v.vouchers.expired}`} b={`${s.vouchers.used} / ${s.vouchers.expired}`} />
              <Row label="Costo del programa por pedido" a={crc0(rows.venue.cost)} b={crc0(rows.shared.cost)} strong />
              <Row label="  como parte del ticket" a={pct((rows.venue.cost / data.avgTicketMinor) * 100, 2)} b={pct((rows.shared.cost / data.avgTicketMinor) * 100, 2)} />
              <Row label="Costo total (cupones canjeados + puntos vigentes por canjear)" a={crc0(v.committedCostMinor + v.accruedLiabilityMinor)} b={crc0(s.committedCostMinor + s.accruedLiabilityMinor)} />
              <Row label="Visitas extra de equilibrio por miembro" a={rows.venue.be.viable ? dec(rows.venue.be.extraVisitsPerMember) : "—"} b={rows.shared.be.viable ? dec(rows.shared.be.extraVisitsPerMember) : "—"} strong />
            </tbody>
          </table>
        </div>
        <Note tone="neutral">Lectura: compartir deja menos puntos vencidos y más gente canjeando, pero emite más (el bono de regreso cuenta entre bares) y cuesta más por pedido; pide un poco más de visitas extra para pagarse. La ventaja real solo se sabe midiendo: ver «Cómo medir el retorno».</Note>
      </section>

      <section className="sx-stack sx-tight" aria-labelledby="od-net">
        <h2 id="od-net" className="sx-h">Cuánto le cuesta a cada bar (modo compartido)</h2>
        <div className="rp-tablewrap">
          <table className="rp-table">
            <caption className="sx-vh">Costo neto por bar en el modo compartido</caption>
            <thead><tr><th scope="col">Bar</th><th scope="col">Entregó en su barra</th><th scope="col">Pagó a otros</th><th scope="col">Recibió de otros</th><th scope="col">Costo neto</th></tr></thead>
            <tbody>
              {data.venues.map((x) => {
                const p = s.perVenue[x.id];
                return p ? <tr key={x.id}><th scope="row">{x.name}</th><td>{crc0(p.borneMinor)}</td><td>{crc0(p.settlementPaidMinor)}</td><td>{crc0(p.settlementReceivedMinor)}</td><td><strong>{crc0(p.netCostMinor)}</strong></td></tr> : null;
              })}
            </tbody>
          </table>
        </div>
        <span className="sx-muted sx-xs">Lo que los bares se pagan entre sí suma cero: lo que paga uno lo recibe otro. Los costos netos de los tres bares suman el costo real de las recompensas.</span>
      </section>

      <section className="sx-stack sx-tight" aria-labelledby="od-assume">
        <h2 id="od-assume" className="sx-h">Tus supuestos</h2>
        <div className="sx-card sx-stack">
          <Slider id="margin" label="Margen de contribución por visita" value={margin} min={30} max={80} step={1} unit="%" onChange={setMargin} hint="Lo que queda de un ticket tras costo de producto y personal variable. Usá el tuyo." />
          <Slider id="earn" label="Porcentaje que se convierte en puntos" value={earn} min={2} max={10} step={1} unit="%" onChange={setEarn} hint={`Hoy ${data.earnPercent} %. Supone que la parte canjeada y el tipo de recompensas no cambian.`} />
          <Slider id="fixed" label="Costo fijo por bar y mes (₡)" value={fixedVenue} min={0} max={150_000} step={5_000} unit="" display={formatCrc(fixedVenue * 100)} onChange={setFixedVenue} hint="Tiempo de la barra y material. El modo compartido suma además una conciliación entre bares." />
        </div>
      </section>

      <section className="sx-stack sx-tight" aria-labelledby="od-roi">
        <h2 id="od-roi" className="sx-h">Cómo medir el retorno</h2>
        <div className="sx-card sx-stack">
          <Slider id="extra" label="Visitas adicionales por miembro que medís" value={extra} min={0} max={4} step={0.1} unit="" display={`${dec(extra)} visitas`} onChange={setExtra} hint="Cuántas visitas más hace un miembro en el período, frente a un grupo parecido que no está en el programa." />
          <div className="rp-grid2">
            {(["venue", "shared"] as const).map((mode) => {
              const r = programReturn(rows[mode].input, extra);
              return (
                <div key={mode} className="sx-stack sx-tight">
                  <span className="sx-pill" style={{ width: "fit-content" }}>{LABEL[mode]}</span>
                  <div className="rp-big" aria-live="polite">{r.netMinor >= 0 ? "+" : "−"}{crc0(Math.abs(r.netMinor))}</div>
                  <span className="sx-sm">{r.netMinor >= 0 ? "El programa ya se pagó" : "Todavía no se paga"}: ganancia por visitas extra {crc0(r.gainMinor)}, costo {crc0(r.costMinor)}. Retorno {pct(r.roi * 100, 0)}.</span>
                </div>
              );
            })}
          </div>
        </div>
        <div className="sx-card sx-stack sx-tight">
          <strong>Qué mirar cada semana</strong>
          <ol className="rp-steps">
            <li><strong>Regreso a {data.returnWindowDays} días:</strong> de quienes compraron, cuántos vuelven dentro de la ventana, frente a un grupo de control sin programa. Es la medida central.</li>
            <li><strong>Visitas por miembro</strong> y su diferencia con el control: es el número que se compara con las visitas de equilibrio de arriba.</li>
            <li><strong>Costo por pedido</strong> y su parte del ticket (hoy {pct((rows.venue.cost / data.avgTicketMinor) * 100, 2)} por local, {pct((rows.shared.cost / data.avgTicketMinor) * 100, 2)} compartido).</li>
            <li><strong>Fuga y cupones vencidos sin usar:</strong> puntos que vencen y cupones sin usar bajan el costo, pero también dicen que la recompensa no motiva.</li>
            <li><strong>Devoluciones:</strong> puntos revertidos y puntos que ya no se pudieron recuperar ({formatNumber(v.unrecoveredPoints)} en el escenario por local).</li>
          </ol>
          <span className="sx-muted sx-sm">Sin grupo de control no se puede decir que las visitas extra vienen del programa. Backend debe marcar quién entra al piloto y quién queda de control antes de arrancar.</span>
        </div>
      </section>

      <p className="sx-muted sx-sm"><Link href="/recompensas">Ver lo que ve el cliente</Link> · documento con las cifras y el contrato: docs/negocio/recompensas-piloto.md</p>
    </div>
  );
}

function Row({ label, a, b, strong = false }: { label: string; a: string; b: string; strong?: boolean }) {
  const content = (x: string) => (strong ? <strong>{x}</strong> : x);
  return <tr><th scope="row">{label.trim()}</th><td>{content(a)}</td><td>{content(b)}</td></tr>;
}

function Slider({ id, label, value, min, max, step, unit, display, onChange, hint }: { id: string; label: string; value: number; min: number; max: number; step: number; unit: string; display?: string; onChange: (n: number) => void; hint: string }) {
  return (
    <div className="sx-field">
      <label htmlFor={`rp-${id}`}><span style={{ display: "flex", justifyContent: "space-between", gap: 12 }}><span>{label}</span><strong>{display ?? `${value}${unit ? ` ${unit}` : ""}`}</strong></span></label>
      <input id={`rp-${id}`} className="rp-range" type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-describedby={`rp-${id}-h`} />
      <span id={`rp-${id}-h`} className="sx-muted sx-xs">{hint}</span>
    </div>
  );
}
