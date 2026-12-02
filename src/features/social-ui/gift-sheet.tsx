"use client";
import { Check, Gift, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AvatarView } from "@/features/game/components/avatar-view";
import type { AvatarCard } from "@/features/game/types";
import { money, socialApi } from "./api";
import type { ProductOption } from "./server/data";
import { Note, Sheet } from "./ui";

/**
 * Enviar un trago a una amistad presente en un local. La base valida amistad, mayoría de edad de ambos, producto disponible
 * y que el local acepte regalos. El pago es simulado (como en toda la app) y la otra persona decide si acepta.
 */
export function GiftSheet({ to, venue, products, available = true, onClose }: { to: AvatarCard; venue: { id: string; name: string }; products: ProductOption[]; available?: boolean; onClose: () => void }) {
  const router = useRouter();
  const [productId, setProductId] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const product = products.find((p) => p.id === productId);
  const send = async () => {
    if (!product) return setError("Elegí una bebida del menú.");
    setBusy(true);
    setError("");
    const r = await socialApi({ action: "gift_propose", recipientId: to.user_id, venueId: venue.id, productId: product.id, message });
    setBusy(false);
    if (!r.ok) return setError(r.message);
    setDone(true);
    router.refresh();
  };
  return (
    <Sheet open onClose={onClose} title={`Enviar un trago a @${to.username}`}>
      {done ? (
        <div className="sx-stack" style={{ justifyItems: "center", textAlign: "center" }} role="status">
          <Gift size={40} aria-hidden="true" />
          <h3 style={{ margin: 0 }}>Regalo creado</h3>
          <p className="sx-muted">El regalo quedó creado y espera el pago. Cuando el pago de regalos esté integrado al pedido, @{to.username} recibe el aviso y decide si lo acepta.</p>
          <button className="sx-btn sx-btn-lg" onClick={onClose}>Listo</button>
        </div>
      ) : (
        <div className="sx-stack">
          {!available && <Note tone="warn">Enviar tragos todavía no está activado en ONZA: falta integrar el pago al pedido.</Note>}
          <div className="sx-person"><AvatarView card={to} size={44} label={`Avatar de @${to.username}`} /><span className="sx-grow"><strong>@{to.username}</strong><span className="sx-muted sx-sm">En {venue.name}</span></span></div>
          {products.length === 0 ? <Note tone="warn">Este local no tiene bebidas disponibles para regalar ahora.</Note> : (
            <fieldset className="sx-field" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="sx-sm" style={{ fontWeight: 650, marginBottom: 6 }}>Bebida</legend>
              <ul className="sx-list">
                {products.map((p) => (
                  <li key={p.id}>
                    <button type="button" className="sx-person" style={{ width: "100%", cursor: "pointer", textAlign: "left", color: "inherit", font: "inherit" }} aria-pressed={productId === p.id} onClick={() => setProductId(p.id)}>
                      <span className="sx-grow"><strong>{p.name}</strong></span><span>{money(p.price_minor)}</span>{productId === p.id && <Check size={18} aria-hidden="true" />}
                    </button>
                  </li>
                ))}
              </ul>
            </fieldset>
          )}
          <label className="sx-field"><span>Dedicatoria (opcional)</span><input className="sx-input" maxLength={140} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="¡Salud!" /></label>
          <Note>Solo entre amistades mayores de edad y en locales que aceptan regalos. El cobro se hace junto con un pedido; todavía no está integrado.</Note>
          {error && <Note tone="danger">{error}</Note>}
          <button className="sx-btn sx-btn-lg sx-btn-gift" disabled={busy || !product || !available} onClick={send}>{busy ? <><Loader2 size={18} className="sx-spin" aria-hidden="true" />Enviando…</> : `Enviar${product ? ` · ${money(product.price_minor)}` : ""}`}</button>
        </div>
      )}
    </Sheet>
  );
}
