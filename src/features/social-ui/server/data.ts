import "server-only";
import { serverDb } from "@/lib/supabase/server";
import { getVenues } from "@/features/catalog/server/queries";
import { getAvatarMe, getFriendsBoard, getStories, getWallet } from "@/features/game/server/game-service";
import { getGifts, getSocialOverview } from "@/features/social/server/social-service";
import type { AvatarCard, Story } from "@/features/game/types";
import type { GiftOverview } from "@/features/social/types";

export type StoryWithUrl = Story & { url: string | null };
export type ProductOption = { id: string; name: string; price_minor: number };

/** URLs firmadas de corta vida: el bucket es privado y la política de Storage decide qué puede ver cada persona. */
export async function signStories(stories: Story[]): Promise<StoryWithUrl[]> {
  if (!stories.length) return [];
  const db = await serverDb();
  const signed = await db.storage.from("stories").createSignedUrls(stories.map((s) => s.media_path), 3600);
  const urls = new Map((signed.data ?? []).map((s) => [s.path, s.signedUrl]));
  return stories.map((s) => ({ ...s, url: urls.get(s.media_path) ?? null }));
}

/** Productos disponibles por local (para regalar un trago o etiquetar una historia). Solo lectura del catálogo. */
export async function productsByVenue() {
  const db = await serverDb();
  const { data } = await db.from("products").select("id,name,venue_id,price_minor").eq("available", true).eq("archived", false).order("name").limit(500);
  const map: Record<string, ProductOption[]> = {};
  for (const p of data ?? []) (map[p.venue_id] ??= []).push({ id: p.id, name: p.name, price_minor: p.price_minor });
  return map;
}

/** Lo que no es esencial no tumba la pantalla: si falla, esa sección se muestra vacía. */
const soft = async <T,>(p: Promise<T>, fallback: T) => {
  try {
    return await p;
  } catch {
    return fallback;
  }
};

export async function loadAmigos() {
  const [overview, me] = await Promise.all([getSocialOverview(), getAvatarMe()]);
  const [gifts, stories, board, wallet, venues, products] = await Promise.all([
    soft<GiftOverview>(getGifts(), { available: false, received: [], sent: [] }),
    soft(getStories("friends").then(signStories), [] as StoryWithUrl[]),
    soft(getFriendsBoard("xp"), []),
    soft(getWallet(), null),
    soft(getVenues(), []),
    soft(productsByVenue(), {} as Record<string, ProductOption[]>),
  ]);
  const cards: Record<string, AvatarCard> = {};
  for (const e of board) cards[e.avatar.user_id] = e.avatar;
  return {
    overview, me, gifts, stories, cards, wallet, products,
    venues: venues.filter((v) => v.open_state === "open").map((v) => ({ id: v.id, name: v.name, slug: v.slug, zone: v.zone ?? "" })),
  };
}
export type AmigosData = Awaited<ReturnType<typeof loadAmigos>>;
