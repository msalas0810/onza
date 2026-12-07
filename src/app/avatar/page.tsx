import Link from "next/link";
import { ErrorState } from "@/components/ui/primitives";
import { errorMessage } from "@/lib/errors";
import { getAvatarMe, getCoinPackages, getStore, getWallet } from "@/features/game/server/game-service";
import { AvatarStudio, StoreStudio } from "@/features/social-ui/studio";
import "@/features/social-ui/social-ui.css";

export const dynamic = "force-dynamic";

const VIEWS = [
  { id: "avatar", label: "Mi avatar" },
  { id: "inventario", label: "Inventario" },
  { id: "tienda", label: "Tienda" },
] as const;
type View = (typeof VIEWS)[number]["id"];
const fmt = (n: number) => n.toLocaleString("es-CR");
const loadStore = async () => {
  const [store, packages] = await Promise.all([getStore(), getCoinPackages()]);
  return { store, packages };
};

export default async function Page({ searchParams }: { searchParams: Promise<{ vista?: string }> }) {
  const { vista } = await searchParams;
  const view: View = VIEWS.some((v) => v.id === vista) ? (vista as View) : "avatar";
  let data;
  try {
    const [me, wallet] = await Promise.all([getAvatarMe(), getWallet()]);
    data = view === "tienda"
      ? { me, coins: wallet.coins, ...(await loadStore()) }
      : { me, coins: wallet.coins };
  } catch (error) {
    return (
      <div className="page sx">
        <div className="page-head"><h1>Avatar</h1></div>
        <ErrorState message={errorMessage(error)} />
      </div>
    );
  }
  const { me, coins } = data;
  const body = "store" in data
    ? <StoreStudio me={me} store={data.store} packages={data.packages} />
    : <AvatarStudio me={me} view={view === "inventario" ? "inventario" : "avatar"} />;
  return (
    <div className="page sx">
      <div className="sx-stack">
        <div className="sx-row" style={{ justifyContent: "space-between", alignItems: "center" }}>
          <h1 style={{ margin: 0 }}>Avatar</h1>
          <span className="sx-pill sx-pill-accent" aria-label={`Saldo: ${fmt(coins)} Avatar Coins`}>{fmt(coins)} Avatar Coins</span>
        </div>
        <nav className="sx-nav" aria-label="Avatar">
          {VIEWS.map((v) => <Link key={v.id} className="sx-chip" href={v.id === "avatar" ? "/avatar" : `/avatar?vista=${v.id}`} aria-current={v.id === view ? "page" : undefined}>{v.label}</Link>)}
        </nav>
        {body}
      </div>
    </div>
  );
}
