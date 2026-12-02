"use client";
import { Plus } from "lucide-react";
import { useState } from "react";
import { AvatarView } from "@/features/game/components/avatar-view";
import type { ProductOption, StoryWithUrl } from "./server/data";
import { StoryComposerSheet, StoryViewer } from "./stories";

const ago = (iso: string) => { const m = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60000)); return m < 60 ? `hace ${m} min` : `hace ${Math.round(m / 60)} h`; };

export function StoriesFeed({ userId, stories, venues, products }: { userId: string; stories: StoryWithUrl[]; venues: { id: string; name: string }[]; products: Record<string, ProductOption[]> }) {
  const [open, setOpen] = useState<StoryWithUrl | null>(null);
  const [compose, setCompose] = useState(false);
  return (
    <div className="sx-stack">
      <button className="sx-btn sx-btn-lg" onClick={() => setCompose(true)}><Plus size={18} aria-hidden="true" />Compartir un trago</button>
      {stories.length === 0 ? <p className="sx-empty">Todavía no hay historias. Compartí un trago o agregá amistades para ver las suyas.</p> : (
        <ul className="sx-list">
          {stories.map((s) => (
            <li key={s.id}>
              <button className="sx-card sx-stack sx-tight" style={{ width: "100%", cursor: "pointer", color: "inherit", font: "inherit", textAlign: "left" }} onClick={() => setOpen(s)} aria-label={`Historia de @${s.author.username} en ${s.venue_name}`}>
                <span className="sx-row"><AvatarView card={s.author} size={36} label="" /><span className="sx-grow"><strong>{s.mine ? "Tu historia" : `@${s.author.username}`}</strong><span className="sx-muted sx-xs sx-block">{s.venue_name} · {ago(s.created_at)}</span></span></span>
                {s.url && (s.media_type === "video"
                  ? <video className="sx-media" src={s.url} muted playsInline preload="metadata" aria-hidden="true" />
                  // eslint-disable-next-line @next/next/no-img-element
                  : <img className="sx-media" src={s.url} alt="" loading="lazy" />)}
                {s.caption && <span>{s.caption}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {open && <StoryViewer story={open} onClose={() => setOpen(null)} />}
      {compose && <StoryComposerSheet userId={userId} venues={venues} products={products} onClose={() => setCompose(false)} />}
    </div>
  );
}
