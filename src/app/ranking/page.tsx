import { redirect } from "next/navigation";

/** El ranking vive en Juego (Amigos | Mi bar | Costa Rica). Este enlace viejo sigue funcionando. */
export default async function Page({ searchParams }: { searchParams: Promise<{ vista?: string; metrica?: string; local?: string }> }) {
  const { vista, metrica, local } = await searchParams;
  const params = new URLSearchParams({ ranking: vista === "bar" ? "bar" : "amigos" });
  if (metrica) params.set("metrica", metrica);
  if (local) params.set("local", local);
  redirect(`/juego?${params.toString()}`);
}
