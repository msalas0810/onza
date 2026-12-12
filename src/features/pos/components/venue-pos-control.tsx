"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Notice, StatusBadge, Toggle } from "@/components/ui/primitives";
import { posCommand } from "../client";
import { MODULES } from "./pos-admin";
import styles from "@/features/platform/components/platform.module.css";

export type VenuePosSummary = {
  venueId: string; modules: Record<string, boolean>;
  terminals: { id: string; name: string; kind: string; verification: string }[];
  fiscalMode: "off" | "external" | "onza"; priceRules: number; floorPlaced: number; floorTotal: number;
};
const VERIFICATION: Record<string, [tone: "neutral" | "success" | "warning", label: string]> = { theoretical: ["warning", "Teórico"], simulated: ["neutral", "Simulado"], verified: ["success", "Verificado"] };
const FISCAL = { off: "Desactivada", external: "Sistema externo", onza: "Onza (sin envío a Hacienda)" } as const;

/**
 * Control del Mega Admin sobre la caja de un local: activa o desactiva cada módulo y muestra el estado real de cada función.
 * Cada cambio pasa por la misma ruta de caja (rol y local verificados en la base) y queda en la auditoría del local.
 */
export function VenuePosControl({ summary }: { summary: VenuePosSummary }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const toggle = async (id: string, label: string, enabled: boolean) => {
    setBusy(id);
    const r = await posCommand({ command: "module_set", venueId: summary.venueId, module: id, enabled });
    setBusy(null);
    setMsg(r.ok ? { tone: "success", text: `${label}: ${enabled ? "activado" : "desactivado"}. Podés volver a cambiarlo cuando quieras.` } : { tone: "danger", text: r.message });
    if (r.ok) router.refresh();
  };
  return (
    <div className={styles.stack}>
      <h2>Funciones de caja de este local</h2>
      <p className={styles.muted}>Apagar un módulo no borra datos: la información queda guardada y vuelve al reactivarlo.</p>
      {msg && <div aria-live="polite"><Notice tone={msg.tone} title={msg.tone === "success" ? "Listo" : "No se pudo"}>{msg.text}</Notice></div>}
      <div className={styles.stack}>
        {MODULES.map((m) => (
          <Toggle key={m.id} label={`${m.label}${m.ready ? "" : " · en preparación"}`} checked={!!summary.modules[m.id]} disabled={busy !== null || !m.ready}
            onChange={(v) => toggle(m.id, m.label, v)} />
        ))}
      </div>
      <h3>Estado real</h3>
      <ul className={styles.stack}>
        <li>Facturación electrónica: <StatusBadge tone={summary.fiscalMode === "off" ? "neutral" : "warning"}>{FISCAL[summary.fiscalMode]}</StatusBadge> · el envío a Hacienda no está configurado.</li>
        <li>Reglas de precio activas: <strong>{summary.priceRules}</strong></li>
        <li>Plano de mesas: <strong>{summary.floorPlaced}</strong> de {summary.floorTotal} mesas ubicadas</li>
        <li>
          Terminales: {summary.terminals.length === 0 ? "ninguna" : summary.terminals.map((t) => (
            <span key={t.id}> {t.name} <StatusBadge tone={(VERIFICATION[t.verification] ?? VERIFICATION.theoretical)[0]}>{(VERIFICATION[t.verification] ?? VERIFICATION.theoretical)[1]}</StatusBadge></span>
          ))}
        </li>
      </ul>
    </div>
  );
}
