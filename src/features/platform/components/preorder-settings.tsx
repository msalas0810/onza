"use client";
import { useEffect, useState } from "react";
import { Button, Notice, TextField, Toggle } from "@/components/ui/primitives";
import { browserDb } from "@/lib/supabase/browser";
import { panelCommand } from "./panel-command";
import styles from "./platform.module.css";

/** Pedidos anticipados del local: encender, anticipación mínima y ventana máxima. La base valida rol, empresa y rangos. */
export function PreorderSettings({ venueId }: { venueId: string }) {
  const [v, setV] = useState<{ enabled: boolean; lead: string; hours: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  useEffect(() => {
    let closed = false;
    void browserDb()
      .from("venues")
      .select("preorder_enabled,preorder_lead_minutes,preorder_max_hours")
      .eq("id", venueId)
      .maybeSingle()
      .then(({ data }) => {
        if (!closed && data) setV({ enabled: data.preorder_enabled, lead: String(data.preorder_lead_minutes), hours: String(data.preorder_max_hours) });
      });
    return () => {
      closed = true;
    };
  }, [venueId]);
  if (!v) return null;
  async function save() {
    if (!v) return;
    setBusy(true);
    setMsg(null);
    const r = await panelCommand({ command: "venue_preorder", venueId, enabled: v.enabled, leadMinutes: Number(v.lead), maxHours: Number(v.hours) });
    setBusy(false);
    setMsg(r.ok ? { tone: "success", text: "Pedidos anticipados guardados." } : { tone: "danger", text: r.message });
  }
  return (
    <fieldset className={styles.stack}>
      <legend className={styles.muted}>Pedidos anticipados</legend>
      <Toggle label="Permitir programar el retiro para más tarde" checked={v.enabled} onChange={(enabled) => setV({ ...v, enabled })} />
      {v.enabled && (
        <div className={styles.form}>
          <TextField label="Anticipación mínima (minutos)" type="number" min={5} max={120} value={v.lead} onChange={(e) => setV({ ...v, lead: e.target.value })}
            hint="El pedido entra a la cola del equipo esa cantidad de minutos antes de la hora elegida." />
          <TextField label="Ventana máxima (horas)" type="number" min={1} max={72} value={v.hours} onChange={(e) => setV({ ...v, hours: e.target.value })} />
        </div>
      )}
      {msg && <Notice tone={msg.tone === "success" ? "success" : "danger"} title={msg.tone === "success" ? "Listo" : "No se pudo guardar"}>{msg.text}</Notice>}
      <div><Button loading={busy} onClick={save}>Guardar pedidos anticipados</Button></div>
    </fieldset>
  );
}
