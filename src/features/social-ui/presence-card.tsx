"use client";
import { MapPin } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { AvatarMe } from "@/features/game/types";
import { checkinMinutes, type SocialOverview } from "@/features/social/types";
import { formatClock } from "@/lib/clock";
import { socialApi } from "./api";
import { Note } from "./ui";

export type PresenceVenue = { id: string; name: string; zone: string };

/**
 * «Estoy acá» con la visibilidad a la vista. La persona elige el local (no se usa el GPS para marcarla) y por defecto nadie ve
 * su nombre: compartir con amistades es una elección explícita, que se puede cambiar o terminar en cualquier momento.
 */
export function PresenceCard({
  checkin,
  venues,
  avatarPresence,
  venueId,
  onVenueChange,
}: {
  checkin: SocialOverview["checkin"];
  venues: readonly PresenceVenue[];
  avatarPresence: AvatarMe["presence"];
  /** Local elegido desde fuera (mapa o ficha). Sin esto, la tarjeta maneja su propio selector. */
  venueId?: string | null;
  onVenueChange?: (id: string) => void;
}) {
  const router = useRouter();
  const [own, setOwn] = useState(venues[0]?.id ?? "");
  const chosen = venues.some((v) => v.id === venueId) ? venueId! : own;
  const [minutes, setMinutes] = useState<(typeof checkinMinutes)[number]>(120);
  const [share, setShare] = useState(false);
  const [sending, setSending] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  // Bloqueado hasta que la pantalla ya muestre el estado nuevo, para que un segundo toque no caiga en controles viejos.
  const busy = sending || refreshing;
  const [msg, setMsg] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);
  const hidden = avatarPresence === "nobody";

  const act = async (body: Record<string, unknown>, ok: string) => {
    setSending(true);
    setMsg(null);
    const r = await socialApi(body);
    setSending(false);
    setMsg(r.ok ? { tone: "ok", text: ok } : { tone: "danger", text: r.message });
    if (r.ok) startRefresh(() => router.refresh());
    return r.ok;
  };
  // El cambio se ve al tocar; si no se guarda, vuelve al valor anterior con el motivo.
  const [chosenShare, setChosenShare] = useState<boolean | null>(null);
  const sharing = chosenShare ?? checkin?.share ?? false;
  const visibility = (name: string, value: boolean, set: (next: boolean) => void) => (
    <fieldset className="sx-visibility" disabled={busy}>
      <legend>Quién te ve</legend>
      <label className="sx-check">
        <input type="radio" name={name} checked={!value} onChange={() => set(false)} />
        <span>
          <strong>Nadie</strong>
          <span className="sx-muted sx-sm sx-block">Solo suma al movimiento del local, sin tu nombre.</span>
        </span>
      </label>
      <label className="sx-check">
        <input type="radio" name={name} checked={value} disabled={hidden} onChange={() => set(true)} />
        <span>
          <strong>Mis amistades</strong>
          <span className="sx-muted sx-sm sx-block">Ven en qué local estás hasta que venza. Nunca tu ubicación exacta.</span>
        </span>
      </label>
      {hidden ? (
        <p className="sx-muted sx-sm">
          Tu privacidad está en «Nadie», así que no aparecés para otras personas. <Link href="/avatar">Cambiarla</Link>
        </p>
      ) : (
        avatarPresence === "everyone" && (
          <p className="sx-muted sx-sm">
            Elegiste «Todos en el bar» para tu avatar: si compartís, también lo ve quien abra ese local. <Link href="/avatar">Cambiarlo</Link>
          </p>
        )
      )}
    </fieldset>
  );

  return (
    <section className="sx-card sx-stack sx-tight" aria-labelledby="checkin-t">
      <h2 id="checkin-t" className="sx-h">
        ¿Dónde estás?
      </h2>
      {checkin ? (
        <>
          <p className="sx-row" style={{ margin: 0 }}>
            <MapPin size={18} aria-hidden="true" style={{ flex: "none" }} />
            <span className="sx-grow">
              Estás en <strong>{checkin.venueName}</strong> hasta las {formatClock(checkin.expiresAt)}
            </span>
          </p>
          <p className={`sx-pill ${sharing && !hidden ? "sx-pill-accent" : ""}`} style={{ justifySelf: "start" }}>
            {sharing && !hidden ? "Te ven tus amistades" : "Nadie ve tu nombre"}
          </p>
          {visibility("visibility-active", sharing && !hidden, async (next) => {
            if (next === sharing) return;
            setChosenShare(next);
            const saved = await act({ action: "share", share: next }, next ? "Tus amistades ven dónde estás." : "Dejaste de compartir dónde estás.");
            if (!saved) setChosenShare(!next);
          })}
          <button
            className="sx-btn sx-btn-ghost"
            type="button"
            disabled={busy}
            onClick={async () => {
              if (await act({ action: "checkout" }, "Terminaste tu presencia.")) setChosenShare(null);
            }}
          >
            Ya me fui
          </button>
        </>
      ) : venues.length === 0 ? (
        <p className="sx-muted" style={{ margin: 0 }}>
          No hay locales abiertos ahora.
        </p>
      ) : (
        <>
          <label className="sx-field">
            <span>Local</span>
            <select
              className="sx-input"
              value={chosen}
              onChange={(e) => {
                setOwn(e.target.value);
                onVenueChange?.(e.target.value);
              }}
            >
              {venues.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                  {v.zone ? ` · ${v.zone}` : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="sx-field">
            <span>Por cuánto tiempo</span>
            <select className="sx-input" value={minutes} onChange={(e) => setMinutes(Number(e.target.value) as (typeof checkinMinutes)[number])}>
              {checkinMinutes.map((m) => (
                <option key={m} value={m}>
                  {m / 60} {m === 60 ? "hora" : "horas"}
                </option>
              ))}
            </select>
          </label>
          {visibility("visibility-new", share && !hidden, setShare)}
          <button
            className="sx-btn"
            type="button"
            disabled={busy || !chosen}
            onClick={() => {
              setChosenShare(null);
              act(
                { action: "checkin", venueId: chosen, minutes, share: share && !hidden },
                share && !hidden ? "Listo, tus amistades ven que estás acá." : "Listo. Sumaste al movimiento sin mostrar tu nombre.",
              );
            }}
          >
            <MapPin size={16} aria-hidden="true" />
            Estoy acá
          </button>
        </>
      )}
      {msg && <Note tone={msg.tone}>{msg.text}</Note>}
    </section>
  );
}
