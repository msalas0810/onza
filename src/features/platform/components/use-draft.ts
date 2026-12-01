"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export type DraftStatus = { kind: "idle" } | { kind: "saving" } | { kind: "saved"; at: string } | { kind: "error" };
type Stored<T> = { payload: T; updated_at: string };

/**
 * Autoguardado de un formulario en el servidor (borradores del operador). Guarda 1,5 s después del último cambio, ofrece recuperar
 * el borrador al volver y lo descarta al terminar. Si falla, lo dice en pantalla (no en un aviso efímero).
 */
export function useDraft<T extends Record<string, unknown>>(key: string, value: T, opts: { title: string; enabled: boolean }) {
  const [status, setStatus] = useState<DraftStatus>({ kind: "idle" });
  const [pending, setPending] = useState<Stored<T> | null>(null);
  const loaded = useRef(false);
  const last = useRef("");

  useEffect(() => {
    let live = true;
    fetch(`/api/platform-admin/drafts?key=${encodeURIComponent(key)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { data?: Stored<T> | null } | null) => {
        if (!live) return;
        if (body?.data?.payload) setPending(body.data);
        last.current = JSON.stringify(value);
        loaded.current = true;
      })
      .catch(() => {
        loaded.current = true;
      });
    return () => {
      live = false;
    };
    // Solo al montar: el valor inicial no debe disparar un guardado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (!opts.enabled || !loaded.current || pending) return;
    const raw = JSON.stringify(value);
    if (raw === last.current) return;
    const t = setTimeout(async () => {
      setStatus({ kind: "saving" });
      const r = await fetch("/api/platform-admin/drafts", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, title: opts.title.slice(0, 120), payload: value }),
      }).catch(() => null);
      if (r?.ok) {
        last.current = raw;
        setStatus({ kind: "saved", at: new Date().toLocaleTimeString("es-CR", { hour: "2-digit", minute: "2-digit" }) });
      } else setStatus({ kind: "error" });
    }, 1500);
    return () => clearTimeout(t);
  }, [key, value, opts.enabled, opts.title, pending]);

  const discard = useCallback(async () => {
    setPending(null);
    await fetch(`/api/platform-admin/drafts?key=${encodeURIComponent(key)}`, { method: "DELETE" }).catch(() => null);
    setStatus({ kind: "idle" });
  }, [key]);

  /** Acepta el borrador encontrado: lo devuelve para que el formulario lo cargue. */
  const take = useCallback(() => {
    const p = pending;
    setPending(null);
    if (p) last.current = JSON.stringify(p.payload);
    return p?.payload ?? null;
  }, [pending]);

  return { status, pending, take, discard };
}
