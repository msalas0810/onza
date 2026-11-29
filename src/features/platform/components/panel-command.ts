/** Llamada al servidor del panel de empresa: devuelve el resultado o un mensaje en español (la base valida rol, alcance y empresa). */
export async function panelCommand<T = unknown>(body: Record<string, unknown>): Promise<{ ok: true; result: T } | { ok: false; message: string }> {
  try {
    const res = await fetch("/api/panel/commands", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => null);
    return res.ok && data?.ok ? { ok: true, result: data.result as T } : { ok: false, message: data?.message ?? "No pudimos completar la operación." };
  } catch {
    return { ok: false, message: "No pudimos conectar con el servicio." };
  }
}
