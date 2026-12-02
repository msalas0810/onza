import { ErrorState } from "@/components/ui/primitives";
import { errorMessage } from "@/lib/errors";
import { ReferralCard } from "@/features/social/components/referral-card";
import { AmigosHome } from "@/features/social-ui/amigos-home";
import { SocialNav } from "@/features/social-ui/nav";
import { loadAmigos } from "@/features/social-ui/server/data";
import "@/features/social-ui/social-ui.css";

export const dynamic = "force-dynamic";

export default async function FriendsPage({ searchParams }: { searchParams: Promise<{ agregar?: string }> }) {
  const { agregar } = await searchParams;
  let data;
  try {
    data = await loadAmigos();
  } catch (error) {
    return (
      <div className="page sx">
        <div className="page-head"><h1>Amigos</h1></div>
        <ErrorState message={errorMessage(error)} />
      </div>
    );
  }
  return (
    <div className="page sx">
      <div className="sx-stack">
        <SocialNav current="/amigos" />
        <AmigosHome data={data} invite={agregar?.slice(0, 40)} />
        <ReferralCard />
      </div>
    </div>
  );
}
