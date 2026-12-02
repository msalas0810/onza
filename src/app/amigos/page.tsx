import Link from "next/link";
import { ErrorState } from "@/components/ui/primitives";
import { errorMessage } from "@/lib/errors";
import { ReferralCard } from "@/features/social/components/referral-card";
import { AmigosHome } from "@/features/social-ui/amigos-home";
import { DrinksView } from "@/features/social-ui/drinks-view";
import { SocialNav } from "@/features/social-ui/nav";
import { OutingsView } from "@/features/social-ui/outings-view";
import { loadAmigos, loadDrinks, loadOutings } from "@/features/social-ui/server/data";
import "@/features/social-ui/social-ui.css";

export const dynamic = "force-dynamic";
const VIEWS = [
  { id: "inicio", label: "Inicio" },
  { id: "drinks", label: "Mis drinks" },
  { id: "salidas", label: "Salidas" },
] as const;
type View = (typeof VIEWS)[number]["id"];

async function content(view: View, invite?: string) {
  if (view === "drinks") {
    const d = await loadDrinks();
    return <DrinksView data={d.data} me={d.me} venues={d.venues} outings={d.outings} />;
  }
  if (view === "salidas") {
    const d = await loadOutings();
    return <OutingsView outings={d.outings} friends={d.friends} venues={d.venues} />;
  }
  return (
    <>
      <AmigosHome data={await loadAmigos()} invite={invite} />
      <ReferralCard />
    </>
  );
}

export default async function FriendsPage({ searchParams }: { searchParams: Promise<{ agregar?: string; vista?: string }> }) {
  const { agregar, vista } = await searchParams;
  const view: View = VIEWS.some((v) => v.id === vista) ? (vista as View) : "inicio";
  let body;
  try {
    body = await content(view, agregar?.slice(0, 40));
  } catch (error) {
    body = <ErrorState message={errorMessage(error)} />;
  }
  return (
    <div className="page sx">
      <div className="sx-stack">
        <SocialNav current="/amigos" />
        <nav className="sx-nav" aria-label="Amigos">
          {VIEWS.map((v) => <Link key={v.id} className="sx-chip" href={v.id === "inicio" ? "/amigos" : `/amigos?vista=${v.id}`} aria-current={v.id === view ? "page" : undefined}>{v.label}</Link>)}
        </nav>
        {body}
      </div>
    </div>
  );
}
