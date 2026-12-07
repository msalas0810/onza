import { ResetPasswordForm } from "@/features/account/components/simple-forms";
import { AccessFrame } from "@/components/ui/access-frame";
import { safeNext } from "@/lib/access-policy";

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <AccessFrame title="Nueva contraseña">
      <ResetPasswordForm next={safeNext(next)} />
    </AccessFrame>
  );
}
