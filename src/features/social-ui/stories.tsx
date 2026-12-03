"use client";
import { newId } from "@/lib/new-id";
import { Flag, Loader2, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { browserDb } from "@/lib/supabase/browser";
import { gameApi } from "@/features/game/client-api";
import { AvatarView } from "@/features/game/components/avatar-view";
import type { AvatarCard } from "@/features/game/types";
import type { ProductOption, StoryWithUrl } from "./server/data";
import { Note, Sheet } from "./ui";

const IMAGE: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const VIDEO: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm" };
const ago = (iso: string) => { const m = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60000)); return m < 60 ? `hace ${m} min` : `hace ${Math.round(m / 60)} h`; };

/** Fila de historias: la tuya primero (para publicar) y luego una por amistad. */
export function StoryRow({ stories, me, onAdd }: { stories: StoryWithUrl[]; me: AvatarCard; onAdd: () => void }) {
  const [open, setOpen] = useState<StoryWithUrl | null>(null);
  const byAuthor = new Map<string, StoryWithUrl[]>();
  for (const s of stories) byAuthor.set(s.author.user_id, [...(byAuthor.get(s.author.user_id) ?? []), s]);
  return (
    <>
      <div className="sx-stories">
        <button className="sx-story" onClick={onAdd} aria-label="Publicar una Drink Story">
          <span className="sx-story-ring" data-add="true"><AvatarView card={me} size={60} label="" /></span>
          <span className="sx-story-n"><Plus size={12} aria-hidden="true" /> Tu historia</span>
        </button>
        {[...byAuthor.values()].map((list) => (
          <button key={list[0].author.user_id} className="sx-story" onClick={() => setOpen(list[0])} aria-label={`Historia de @${list[0].author.username} en ${list[0].venue_name}`}>
            <span className="sx-story-ring"><AvatarView card={list[0].author} size={60} label="" /></span>
            <span className="sx-story-n">@{list[0].author.username}</span>
          </button>
        ))}
        {byAuthor.size === 0 && <p className="sx-muted sx-sm" style={{ alignSelf: "center" }}>Tus amistades todavía no publicaron historias.</p>}
      </div>
      {open && <StoryViewer story={open} onClose={() => setOpen(null)} />}
    </>
  );
}

export function StoryViewer({ story, onClose }: { story: StoryWithUrl; onClose: () => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);
  const [reason, setReason] = useState("");
  const [reporting, setReporting] = useState(false);
  const act = async (body: Record<string, unknown>, ok: string, close = false) => {
    setBusy(true);
    const r = await gameApi(body);
    setBusy(false);
    if (!r.ok) return setMsg({ tone: "danger", text: r.message });
    setMsg({ tone: "ok", text: ok });
    router.refresh();
    if (close) onClose();
  };
  return (
    <Sheet open onClose={onClose} title={`@${story.author.username} · ${story.venue_name}`}>
      {story.url ? (story.media_type === "video"
        ? <video className="sx-media" src={story.url} controls playsInline autoPlay muted aria-label={story.caption || "Video del trago"} />
        // eslint-disable-next-line @next/next/no-img-element
        : <img className="sx-media" src={story.url} alt={story.caption || "Foto del trago"} />) : <Note tone="warn">No pudimos cargar el archivo.</Note>}
      {story.caption && <p style={{ margin: 0 }}>{story.caption}</p>}
      <p className="sx-muted sx-sm" style={{ margin: 0 }}>{ago(story.created_at)} · {story.venue_name}</p>
      {story.product_link && <Link className="sx-btn sx-btn-ghost" href={story.product_link}>Ver este trago en el menú</Link>}
      {msg && <Note tone={msg.tone}>{msg.text}</Note>}
      {story.mine ? (
        <button className="sx-btn sx-btn-danger" disabled={busy} onClick={() => act({ action: "story_delete", storyId: story.id }, "Historia borrada.", true)}><Trash2 size={16} aria-hidden="true" />Borrar mi historia</button>
      ) : reporting ? (
        <div className="sx-stack sx-tight">
          <label className="sx-field"><span>¿Qué pasa con esta historia?</span><input className="sx-input" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
          <button className="sx-btn" disabled={busy || reason.trim().length < 3} onClick={() => act({ action: "story_report", storyId: story.id, reason }, "Gracias, lo vamos a revisar.")}>Enviar reporte</button>
        </div>
      ) : <button className="sx-btn sx-btn-ghost" onClick={() => setReporting(true)}><Flag size={16} aria-hidden="true" />Reportar</button>}
    </Sheet>
  );
}

/** Publica una Drink Story: sube la foto o el video al bucket privado y registra la historia (la base valida todo). */
export function StoryComposerSheet({ userId, venues, products, onClose }: { userId: string; venues: { id: string; name: string }[]; products: Record<string, ProductOption[]>; onClose: () => void }) {
  const router = useRouter();
  const [venueId, setVenueId] = useState(venues[0]?.id ?? "");
  const [productId, setProductId] = useState("");
  const [caption, setCaption] = useState("");
  const [visibility, setVisibility] = useState<"friends" | "public">("friends");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const publish = async () => {
    setError("");
    if (!file) return setError("Elegí una foto o un video.");
    const ext = IMAGE[file.type] ?? VIDEO[file.type];
    if (!ext) return setError("Usá una foto JPG, PNG o WebP, o un video MP4 o WebM.");
    const isVideo = file.type.startsWith("video/");
    if (file.size > (isVideo ? 50 : 10) * 1024 * 1024) return setError(isVideo ? "El video supera los 50 MB." : "La foto supera los 10 MB.");
    setBusy(true);
    const path = `${userId}/story-${newId()}.${ext}`;
    const up = await browserDb().storage.from("stories").upload(path, file, { contentType: file.type, upsert: false });
    if (up.error) { setBusy(false); return setError("No pudimos subir el archivo. Intentá de nuevo."); }
    const r = await gameApi({ action: "story_create", venueId, productId: productId || null, mediaPath: path, mediaType: isVideo ? "video" : "image", caption, visibility });
    setBusy(false);
    if (!r.ok) { await browserDb().storage.from("stories").remove([path]); return setError(r.message); }
    router.refresh();
    onClose();
  };
  return (
    <Sheet open onClose={onClose} title="Nueva Drink Story">
      {venues.length === 0 ? <Note tone="warn">No hay locales disponibles para publicar ahora.</Note> : (
        <form className="sx-stack" onSubmit={(e) => { e.preventDefault(); publish(); }} noValidate>
          <label className="sx-field"><span>Local</span><select className="sx-input" value={venueId} onChange={(e) => { setVenueId(e.target.value); setProductId(""); }}>{venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
          <label className="sx-field"><span>Trago del menú (opcional)</span><select className="sx-input" value={productId} onChange={(e) => setProductId(e.target.value)}><option value="">Sin producto</option>{(products[venueId] ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label className="sx-field"><span>Foto o video</span><input className="sx-input" type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
          <label className="sx-field"><span>Texto (opcional)</span><input className="sx-input" maxLength={200} value={caption} onChange={(e) => setCaption(e.target.value)} /></label>
          <label className="sx-field"><span>Quién la ve</span><select className="sx-input" value={visibility} onChange={(e) => setVisibility(e.target.value as "friends" | "public")}><option value="friends">Mis amistades</option><option value="public">Todos los que visiten el bar</option></select></label>
          <p className="sx-muted sx-xs" style={{ margin: 0 }}>Duran 24 horas. Solo mayores de 18 años. No subas fotos de otras personas sin su permiso.</p>
          {error && <Note tone="danger">{error}</Note>}
          <button className="sx-btn sx-btn-lg" type="submit" disabled={busy || !venueId}>{busy ? <><Loader2 size={18} aria-hidden="true" />Publicando…</> : "Publicar"}</button>
        </form>
      )}
    </Sheet>
  );
}
