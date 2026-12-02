import { ErrorState } from "@/components/ui/primitives";
import { errorMessage } from "@/lib/errors";
import { getAvatarMe, getCoinPackages, getStore } from "@/features/game/server/game-service";
import { SocialNav } from "@/features/social-ui/nav";
import { StoreStudio } from "@/features/social-ui/studio";
import "@/features/social-ui/social-ui.css";

export const dynamic = "force-dynamic";

export default async function Page() {
  let data;
  try {
    const [store, packages, me] = await Promise.all([getStore(), getCoinPackages(), getAvatarMe()]);
    data = { store, packages, me };
  } catch (error) {
    return (
      <div className="page sx">
        <div className="page-head"><h1>Tienda</h1></div>
        <ErrorState message={errorMessage(error)} />
      </div>
    );
  }
  return (
    <div className="page sx">
      <div className="sx-stack">
        <SocialNav current="/tienda" />
        <h1 style={{ margin: 0 }}>Tienda</h1>
        <StoreStudio me={data.me} store={data.store} packages={data.packages} />
      </div>
    </div>
  );
}
