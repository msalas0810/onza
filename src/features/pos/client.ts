/** Llamada a la caja desde el navegador: resultado o código + mensaje en español. Nunca lanza. */
export type PosResult<T> = { ok: true; result: T } | { ok: false; error: string; message: string };

export async function posCommand<T = unknown>(body: Record<string, unknown>): Promise<PosResult<T>> {
  try {
    const res = await fetch("/api/pos/commands", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = (await res.json().catch(() => null)) as { ok?: boolean; result?: T; error?: string; message?: string } | null;
    if (res.ok && data?.ok) return { ok: true, result: data.result as T };
    return { ok: false, error: data?.error ?? "UNKNOWN_ERROR", message: data?.message ?? "No pudimos completar la operación." };
  } catch {
    return { ok: false, error: "CONNECTION_ERROR", message: "Sin conexión con el servicio. Intentá de nuevo." };
  }
}

/** Clave de idempotencia nueva para un comando (abrir, agregar, cobrar, devolver). */
export const newKey = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;
