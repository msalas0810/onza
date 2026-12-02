import { ErrorState } from "@/components/ui/primitives";
import { errorMessage } from "@/lib/errors";
import { getVenues } from "@/features/catalog/server/queries";
import { getAvatarMe, getStories } from "@/features/game/server/game-service";
import { SocialNav } from "@/features/social-ui/nav";
import { productsByVenue, signStories } from "@/features/social-ui/server/data";
import { StoriesFeed } from "@/features/social-ui/stories-feed";
import "@/features/social-ui/social-ui.css";

export const dynamic = "force-dynamic";

export default async function Page() {
  let data;
  try {
    const [me, venues, stories, products] = await Promise.all([getAvatarMe(), getVenues(), getStories("friends").then(signStories), productsByVenue()]);
    data = { userId: me.user_id, venues: venues.map((v) => ({ id: v.id, name: v.name })), stories, products };
  } catch (error) {
    return (
      <div className="page sx">
        <div className="page-head"><h1>Drink Stories</h1></div>
        <ErrorState message={errorMessage(error)} />
      </div>
    );
  }
  return (
    <div className="page sx">
      <div className="sx-stack">
        <SocialNav current="/historias" />
        <h1 style={{ margin: 0 }}>Drink Stories</h1>
        <StoriesFeed {...data} />
      </div>
    </div>
  );
}
