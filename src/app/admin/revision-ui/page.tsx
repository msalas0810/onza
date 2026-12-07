import Link from "next/link";
import { requirePlatformPage } from "@/lib/platform/page-guard";
import { ReviewStudio } from "@/features/platform/review/review-studio";

export const dynamic = "force-dynamic";

/** Revisión visual del Mega Admin: pantallas reales con dispositivo, tema y observaciones. Solo operador; no ejecuta acciones. */
export default async function Page() {
  await requirePlatformPage("/admin/revision-ui");
  return (
    <>
      <p style={{ margin: 0, padding: "8px 16px" }}><Link href="/admin">← Volver al Mega Admin</Link></p>
      <ReviewStudio />
    </>
  );
}
