"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Redo2, Search, Undo2 } from "lucide-react";
import { Notice } from "@/components/ui/primitives";
import { NAV_ITEMS } from "../nav";
import { usePlatformApi } from "./platform-api";
import { pushRedo, pushUndo, takeRedo, takeUndo, useUndoState, type UndoEntry } from "./undo-stack";
import styles from "./platform.module.css";

export type Crumb = { label: string; href?: string };
type Hit = { kind: string; id: string; title: string; subtitle?: string; venue_id?: string };
const KIND_LABEL: Record<string, string> = { organization: "Empresa", venue: "Establecimiento", order: "Pedido", product: "Producto", account: "Cuenta", page: "Sección" };

const hrefOf = (h: Hit) =>
  h.kind === "organization" ? `/admin/empresas/${h.id}`
  : h.kind === "venue" ? `/admin/establecimientos/${h.id}`
  : h.kind === "order" ? `/admin/pedidos/${h.id}`
  : h.kind === "product" ? `/admin/historial?entidad=public.products&id=${h.id}`
  : h.kind === "account" ? `/admin/clientes/${h.id}`
  : h.id;

/** Encabezado global: atrás/adelante (historial del navegador), migas, búsqueda global (Ctrl/⌘+K) y deshacer/rehacer. */
export function AdminHeader({ trail }: { trail: Crumb[] }) {
  return (
    <header className={styles.topbar}>
      <div className={styles.topRow}>
        <div className={styles.iconRow}>
          <button type="button" className={styles.iconBtn} onClick={() => history.back()} aria-label="Atrás"><ArrowLeft size={18} aria-hidden /></button>
          <button type="button" className={styles.iconBtn} onClick={() => history.forward()} aria-label="Adelante"><ArrowRight size={18} aria-hidden /></button>
        </div>
        <GlobalSearch />
        <UndoRedo />
      </div>
      <nav aria-label="Ubicación" className={styles.crumbs}>
        <ol>
          {trail.map((c, i) => (
            <li key={`${c.label}-${i}`}>
              {c.href && i < trail.length - 1 ? <Link href={c.href}>{c.label}</Link> : <span aria-current={i === trail.length - 1 ? "page" : undefined}>{c.label}</span>}
            </li>
          ))}
        </ol>
      </nav>
    </header>
  );
}

function GlobalSearch() {
  const api = usePlatformApi();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [failed, setFailed] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const term = q.trim();
  const pages = useMemo<Hit[]>(() => {
    const lower = term.toLowerCase();
    return term ? NAV_ITEMS.filter((i) => `${i.label} ${i.keywords ?? ""}`.toLowerCase().includes(lower)).slice(0, 4).map((i) => ({ kind: "page", id: i.href, title: i.label })) : [];
  }, [term]);
  const [remote, setRemote] = useState<{ term: string; items: Hit[] }>({ term: "", items: [] });
  useEffect(() => {
    if (term.length < 2) return;
    let live = true;
    const t = setTimeout(async () => {
      const r = await api.get<{ items: Hit[] }>({ view: "search", q: term });
      if (!live) return;
      setFailed(!r.ok);
      setRemote({ term, items: r.ok ? r.result.items : [] });
      setActive(0);
    }, 200);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [term, api]);
  const hits = useMemo(() => [...pages, ...(term.length >= 2 && remote.term === term ? remote.items : [])], [pages, remote, term]);

  const go = (h: Hit) => {
    setOpen(false);
    setQ("");
    router.push(hrefOf(h));
  };

  return (
    <div className={styles.search} role="search">
      <Search size={16} aria-hidden className={styles.searchIcon} />
      <input
        ref={input}
        type="search"
        aria-label="Buscar en toda la plataforma (Ctrl+K)"
        placeholder="Buscar empresas, locales, pedidos, cuentas… (Ctrl+K)"
        value={q}
        role="combobox"
        aria-expanded={open && hits.length > 0}
        aria-controls={listId}
        aria-activedescendant={open && hits[active] ? `${listId}-${active}` : undefined}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, hits.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          else if (e.key === "Enter" && hits[active]) { e.preventDefault(); go(hits[active]); }
          else if (e.key === "Escape") setOpen(false);
        }}
      />
      {open && (hits.length > 0 || failed || q.trim().length >= 2) && (
        <ul id={listId} role="listbox" className={styles.searchList}>
          {hits.map((h, i) => (
            <li key={`${h.kind}-${h.id}`} id={`${listId}-${i}`} role="option" aria-selected={i === active}>
              <a href={hrefOf(h)} onMouseDown={(e) => { e.preventDefault(); go(h); }}>
                <span className={styles.badge}>{KIND_LABEL[h.kind] ?? h.kind}</span> <strong>{h.title}</strong>
                {h.subtitle && <span className={styles.muted}> · {h.subtitle}</span>}
              </a>
            </li>
          ))}
          {hits.length === 0 && <li className={styles.muted} role="option" aria-selected={false}>{failed ? "No se pudo buscar. Intente de nuevo." : "Sin resultados."}</li>}
        </ul>
      )}
    </div>
  );
}

function UndoRedo() {
  const api = usePlatformApi();
  const router = useRouter();
  const { undo, redo } = useUndoState();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ text: string; versionId?: number } | null>(null);

  const apply = useCallback(
    async (entry: UndoEntry, side: "before" | "after") => {
      // Deshacer revierte en orden inverso; rehacer, en el orden original.
      const ids = side === "before" ? [...entry.versionIds].reverse() : entry.versionIds;
      for (const versionId of ids) {
        const r = await api.command<{ ok: boolean; error?: string }>(
          { command: "history_restore", versionId, side, reason: side === "before" ? "Deshacer desde el panel" : "Rehacer desde el panel" },
          { track: false },
        );
        if (!r.ok) return { text: r.message, versionId };
        if (!r.result.ok) return { text: "El registro cambió después de esa acción. Revíselo en el comparador antes de revertir.", versionId };
      }
      return null;
    },
    [api],
  );

  async function run(kind: "undo" | "redo") {
    const entry = kind === "undo" ? takeUndo() : takeRedo();
    if (!entry) return;
    setBusy(true);
    setProblem(null);
    const failure = await apply(entry, kind === "undo" ? "before" : "after");
    setBusy(false);
    if (failure) {
      (kind === "undo" ? pushUndo : pushRedo)(entry);
      setProblem(failure);
      return;
    }
    (kind === "undo" ? pushRedo : pushUndo)(entry);
    router.refresh();
  }

  const lastUndo = undo.at(-1);
  const lastRedo = redo.at(-1);
  return (
    <div className={styles.iconRow}>
      <button type="button" className={styles.iconBtn} disabled={!lastUndo || busy} onClick={() => run("undo")}
        aria-label={lastUndo ? `Deshacer: ${lastUndo.title}` : "Deshacer (no hay cambios en esta pestaña)"} title={lastUndo ? `Deshacer: ${lastUndo.title}` : "Nada para deshacer"}>
        <Undo2 size={18} aria-hidden />
      </button>
      <button type="button" className={styles.iconBtn} disabled={!lastRedo || busy} onClick={() => run("redo")}
        aria-label={lastRedo ? `Rehacer: ${lastRedo.title}` : "Rehacer (nada para rehacer)"} title={lastRedo ? `Rehacer: ${lastRedo.title}` : "Nada para rehacer"}>
        <Redo2 size={18} aria-hidden />
      </button>
      {problem && (
        <div className={styles.floatNotice} role="alert">
          <Notice tone="warning" title="No se pudo revertir">
            {problem.text}{" "}
            {problem.versionId && <Link href={`/admin/historial/${problem.versionId}`}>Abrir el comparador</Link>}{" "}
            <button type="button" className="btn quiet sm" onClick={() => setProblem(null)}>Cerrar</button>
          </Notice>
        </div>
      )}
    </div>
  );
}
