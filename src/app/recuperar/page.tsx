import { RecoverForm } from "@/features/account/components/simple-forms";
import { AccessFrame } from "@/components/ui/access-frame";
import { safeNext } from "@/lib/access-policy";

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <AccessFrame
      title="Recuperá tu contraseña"
      subtitle="Te enviamos un enlace a tu correo para crear una nueva."
    >
      <RecoverForm next={safeNext(next)} />
    </AccessFrame>
  );
}
