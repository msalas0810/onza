"use client";
import { useEffect, useState } from "react";
import { Copy, Gift } from "lucide-react";
import { Button, Notice, TextField } from "@/components/ui/primitives";
import { errorMessage } from "@/lib/errors";

type Referral = {
  code: string; referrer_coins: number; referred_coins: number; min_order_minor: number; invited: number; rewarded: number; coins_earned: number;
  applied: { status: "pending" | "rewarded" | "void"; coins: number; by: string | null } | null;
};
const crc = (minor: number) => `₡${Math.round(minor / 100).toLocaleString("es-CR")}`;

/** Invitá amigos: tu código, cuántos entraron y qué ganaste; y, si sos nuevo, el código de quien te invitó (una sola vez). */
export function ReferralCard() {
  const [data, setData] = useState<Referral | null>(null);
  const [failed, setFailed] = useState(false);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  async function load() {
    try {
      const response = await fetch("/api/rewards?referral=1", { cache: "no-store" });
      const body = (await response.json()) as { result?: Referral };
      if (!response.ok || !body.result) throw new Error("referral");
      setData(body.result);
    } catch {
      setFailed(true);
    }
  }
  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, []);

  async function apply() {
    setBusy(true);
    setMsg(null);
    try {
      const response = await fetch("/api/rewards", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "referral_apply", code }) });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(body.error ?? "UNKNOWN_ERROR");
      setMsg({ tone: "success", text: "Código aplicado. Cuando recibas tu primer pedido ganás tus monedas." });
      setCode("");
      await load();
    } catch (e) {
      setMsg({ tone: "danger", text: errorMessage(e instanceof Error ? e : new Error("UNKNOWN_ERROR")) });
    } finally {
      setBusy(false);
    }
  }

  if (failed) return null;
  if (!data) return <p className="muted">Cargando tus invitaciones…</p>;
  const share = `Pedí en Onza con mi código ${data.code}: usá ${data.code} al registrarte y ganás ${data.referred_coins} monedas con tu primer pedido.`;
  return (
    <section className="stack tight" aria-labelledby="referidos-title">
      <h2 id="referidos-title" className="t-title"><Gift size={18} aria-hidden="true" /> Invitá y ganá</h2>
      <p className="muted">Cuando una persona nueva use tu código y reciba su primer pedido (de {crc(data.min_order_minor)} o más), vos ganás {data.referrer_coins} monedas y ella {data.referred_coins}.</p>
      <div className="row">
        <strong aria-label="Tu código de invitación" style={{ fontSize: "1.4rem", letterSpacing: "0.1em" }}>{data.code}</strong>
        <Button
          variant="secondary"
          size="sm"
          onClick={async () => {
            try {
              if (navigator.share) await navigator.share({ text: share });
              else await navigator.clipboard.writeText(share);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          <Copy size={16} aria-hidden="true" /> {copied ? "Listo" : "Compartir"}
        </Button>
      </div>
      <p>Invitaste a {data.invited} · ya premiadas {data.rewarded} · ganaste {data.coins_earned} monedas.</p>
      {data.applied ? (
        <Notice tone={data.applied.status === "rewarded" ? "success" : "neutral"} title="Tu código de invitación">
          {data.applied.status === "pending" && `Usaste el código de ${data.applied.by ?? "un amigo"}. Ganás ${data.referred_coins} monedas con tu primer pedido.`}
          {data.applied.status === "rewarded" && `Ganaste ${data.applied.coins} monedas por el código de ${data.applied.by ?? "tu amigo"}.`}
          {data.applied.status === "void" && "Este código ya no da premio."}
        </Notice>
      ) : (
        <div className="stack tight">
          <TextField label="¿Te invitó alguien? Escribí su código" value={code} maxLength={8} autoCapitalize="characters" onChange={(e) => setCode(e.target.value.toUpperCase())} hint="Solo sirve antes de tu primer pedido entregado." />
          <div><Button loading={busy} disabled={code.trim().length !== 8} onClick={apply}>Aplicar código</Button></div>
        </div>
      )}
      {msg && <div aria-live="polite"><Notice tone={msg.tone} title={msg.tone === "success" ? "Listo" : "No se pudo"}>{msg.text}</Notice></div>}
    </section>
  );
}
