import { ErrorState } from "@/components/ui/primitives";
import { errorMessage } from "@/lib/errors";
import { getAvatarMe } from "@/features/game/server/game-service";
import { SocialNav } from "@/features/social-ui/nav";
import { AvatarStudio } from "@/features/social-ui/studio";
import "@/features/social-ui/social-ui.css";

export const dynamic = "force-dynamic";

export default async function Page() {
  let me;
  try {
    me = await getAvatarMe();
  } catch (error) {
    return (
      <div className="page sx">
        <div className="page-head"><h1>Mi avatar</h1></div>
        <ErrorState message={errorMessage(error)} />
      </div>
    );
  }
  return (
    <div className="page sx">
      <div className="sx-stack">
        <SocialNav current="/avatar" />
        <h1 style={{ margin: 0 }}>Mi avatar</h1>
        <AvatarStudio me={me} />
      </div>
    </div>
  );
}
