/** Llamadas del navegador a /api/social. Devuelven el mensaje en español del servidor cuando algo falla. */
export type Result<T> = { ok: true; result: T } | { ok: false; message: string };
export async function socialApi<T = unknown>(body: Record<string, unknown>): Promise<Result<T>> {
  try {
    const r = await fetch("/api/social", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
    const data = (await r.json().catch(() => null)) as (T & { message?: string }) | null;
    if (r.ok && data) return { ok: true, result: data };
    return { ok: false, message: data?.message ?? "No pudimos completar la operación. Revisá tu conexión y volvé a intentar." };
  } catch {
    return { ok: false, message: "No pudimos conectar con el servicio. Revisá tu conexión." };
  }
}
/** Montos en céntimos (como `price_minor` y el resto de la app). */
export const money = (minor: number) => `₡${Math.round(minor / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
