"use client";
import { Button } from "@/components/ui/primitives";
import { formatNumber } from "@/lib/format";
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Download, SlidersHorizontal } from "lucide-react";
import { formatCrc, formatDate } from "../types";
import styles from "./platform.module.css";

export type Cell = string | number | boolean | null;
export type Row = Record<string, Cell>;
export type Column = {
  key: string;
  label: string;
  /** text (por defecto), number, money (céntimos), date (ISO), badge (usa `labels`/`tones`). */
  type?: "text" | "number" | "money" | "date" | "badge";
  /** Columna enlazada: el destino viene en `row[hrefKey]`. */
  hrefKey?: string;
  /** Muestra un filtro de selección con los valores presentes. */
  filter?: boolean;
  labels?: Record<string, string>;
  tones?: Record<string, "ok" | "warn" | "bad">;
  /** Tono por regla, para valores que no son un conjunto fijo (p. ej. «Falta: empresa, publicar»). Gana sobre `tones`. */
  toneOf?: (value: string) => "ok" | "warn" | "bad" | undefined;
  /** Texto secundario debajo del valor (otra clave de la fila). */
  subKey?: string;
};

const PAGE = 50;
const collator = new Intl.Collator("es", { numeric: true, sensitivity: "base" });

function display(col: Column, v: Cell): string {
  if (v === null || v === undefined || v === "") return "—";
  if (col.type === "money") return formatCrc(Number(v));
  if (col.type === "date") return formatDate(String(v));
  if (col.type === "number") return formatNumber(Number(v));
  if (typeof v === "boolean") return v ? "Sí" : "No";
  return col.labels?.[String(v)] ?? String(v);
}
function exportValue(col: Column, v: Cell): string {
  if (v === null || v === undefined) return "";
  if (col.type === "money") return (Number(v) / 100).toFixed(2);
  if (typeof v === "boolean") return v ? "sí" : "no";
  return col.labels?.[String(v)] ?? String(v);
}
/** Un correo largo se parte solo después de «@» o de un punto (en el teléfono la ficha es angosta), no en medio de una palabra. */
const EMAIL = /^[^\s@]+@[^\s@]+$/;
function breakable(text: string): ReactNode {
  if (!EMAIL.test(text)) return text;
  return text.split(/(?<=[@.])/).map((part, i) => <span key={i}>{i > 0 && <wbr />}{part}</span>);
}
const csvCell = (s: string) => {
  // Evita la inyección de fórmulas al abrir el archivo en una hoja de cálculo.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/**
 * Tabla de datos del Mega Admin: busca, filtra, ordena y exporta a CSV lo que se ve (los filtros aplican también a la exportación).
 * El estado vive en la URL (con el prefijo `id`), así que un enlace reproduce la misma vista y el botón Atrás la respeta.
 * Los datos llegan del servidor ya autorizados; la tabla no pide nada por su cuenta.
 */
export function DataTable({ id, columns, rows, exportName, empty = "No hay registros.", initialSort, selectable = false, rowActions, bulk }: {
  id: string; columns: Column[]; rows: Row[]; exportName: string; empty?: string; initialSort?: { key: string; dir: "asc" | "desc" };
  /** Casillas de selección (cada fila necesita un `id` de texto). */
  selectable?: boolean;
  /** Acciones al final de cada fila (solo desde componentes de cliente: recibe una función). */
  rowActions?: (row: Row) => ReactNode;
  /** Barra de acciones en lote; recibe las filas elegidas y una función para limpiar la selección. */
  bulk?: (selected: Row[], clear: () => void) => ReactNode;
}) {
  const p = (k: string) => `${id}_${k}`;
  const [q, setQ] = useState("");
  const [sort, setSort] = useState(initialSort ?? null);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // En el teléfono los filtros y el orden se pliegan detrás de un botón para que las filas queden a la vista.
  const [toolsOpen, setToolsOpen] = useState(false);
  const activeFilters = Object.values(filters).filter(Boolean).length;

  // Estado inicial desde la URL (enlace directo) y escritura de vuelta sin recargar los datos del servidor.
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const f: Record<string, string> = {};
    for (const c of columns) if (c.filter && sp.get(p(`f_${c.key}`))) f[c.key] = sp.get(p(`f_${c.key}`))!;
    /* eslint-disable react-hooks/set-state-in-effect -- lectura única de la URL al montar */
    setQ(sp.get(p("q")) ?? "");
    setFilters(f);
    const sk = sp.get(p("sort"));
    if (sk && columns.some((c) => c.key === sk)) setSort({ key: sk, dir: sp.get(p("dir")) === "asc" ? "asc" : "desc" });
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const url = new URL(window.location.href);
    const set = (k: string, v: string | null) => (v ? url.searchParams.set(p(k), v) : url.searchParams.delete(p(k)));
    set("q", q.trim() || null);
    set("sort", sort?.key ?? null);
    set("dir", sort?.dir ?? null);
    for (const c of columns) if (c.filter) set(`f_${c.key}`, filters[c.key] || null);
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, "", url.href);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, sort, filters]);

  const options = useMemo(() => {
    const out: Record<string, string[]> = {};
    for (const c of columns) if (c.filter) out[c.key] = [...new Set(rows.map((r) => r[c.key]).filter((v) => v !== null && v !== "").map(String))].sort(collator.compare);
    return out;
  }, [columns, rows]);

  const visible = useMemo(() => {
    const term = q.trim().toLowerCase();
    let list = rows.filter((r) => columns.every((c) => !c.filter || !filters[c.key] || String(r[c.key] ?? "") === filters[c.key]));
    if (term) list = list.filter((r) => columns.some((c) => display(c, r[c.key]).toLowerCase().includes(term) || (c.subKey && String(r[c.subKey] ?? "").toLowerCase().includes(term))));
    if (sort) {
      const col = columns.find((c) => c.key === sort.key);
      const num = col?.type === "number" || col?.type === "money";
      list = [...list].sort((a, b) => {
        const x = a[sort.key], y = b[sort.key];
        if (x === null || x === undefined) return 1;
        if (y === null || y === undefined) return -1;
        const cmp = num ? Number(x) - Number(y) : collator.compare(String(x), String(y));
        return sort.dir === "asc" ? cmp : -cmp;
      });
    }
    return list;
  }, [rows, columns, q, filters, sort]);

  // La selección solo conserva filas que siguen existiendo (tras archivar o filtrar no quedan casillas fantasma).
  const chosen = useMemo(() => visible.filter((r) => selected.has(String(r.id))), [visible, selected]);
  const toggle = (rid: string) => setSelected((cur) => { const n = new Set(cur); if (n.has(rid)) n.delete(rid); else n.add(rid); return n; });
  const pages = Math.max(1, Math.ceil(visible.length / PAGE));
  const current = Math.min(page, pages - 1);
  const slice = visible.slice(current * PAGE, current * PAGE + PAGE);

  function exportCsv() {
    const lines = [columns.map((c) => csvCell(c.label)).join(","), ...visible.map((r) => columns.map((c) => csvCell(exportValue(c, r[c.key]))).join(","))];
    const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${exportName}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const toggleSort = (key: string) => setSort((s) => (s?.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));

  return (
    <div>
      <div className={styles.tableTools} role="search">
        <label className={`field ${styles.grow}`}><span>Buscar en la tabla</span>
          <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} maxLength={100} />
        </label>
        <Button variant="secondary" type="button" className={styles.toolsToggle} aria-expanded={toolsOpen} aria-controls={`${id}-tools`} onClick={() => setToolsOpen((o) => !o)}>
          <SlidersHorizontal size={16} aria-hidden /> Filtrar y ordenar{activeFilters > 0 ? ` · ${activeFilters}` : ""}
        </Button>
        <div id={`${id}-tools`} className={styles.toolsGroup} data-open={toolsOpen || undefined}>
          <label className={`field ${styles.sortField}`}><span>Ordenar por</span>
            <select value={sort ? `${sort.key}:${sort.dir}` : ""} onChange={(e) => { const [key, dir] = e.target.value.split(":"); setSort(key ? { key, dir: dir === "desc" ? "desc" : "asc" } : null); setPage(0); }}>
              <option value="">Sin orden</option>
              {columns.flatMap((c) => [<option key={`${c.key}:asc`} value={`${c.key}:asc`}>{c.label} ↑</option>, <option key={`${c.key}:desc`} value={`${c.key}:desc`}>{c.label} ↓</option>])}
            </select>
          </label>
          {columns.filter((c) => c.filter).map((c) => (
            <label key={c.key} className="field"><span>{c.label}</span>
              <select value={filters[c.key] ?? ""} onChange={(e) => { setFilters((f) => ({ ...f, [c.key]: e.target.value })); setPage(0); }}>
                <option value="">Todos</option>
                {options[c.key].map((o) => <option key={o} value={o}>{c.labels?.[o] ?? o}</option>)}
              </select>
            </label>
          ))}
        </div>
        <Button variant="secondary" onClick={exportCsv} disabled={visible.length === 0} type="button"><Download size={16} aria-hidden /> Exportar CSV</Button>
      </div>
      {selectable && bulk && chosen.length > 0 && (
        <div className={styles.bulkBar} role="region" aria-label="Acciones sobre lo seleccionado">
          <strong>{chosen.length} seleccionado{chosen.length === 1 ? "" : "s"}</strong>
          <div className={styles.actions}>{bulk(chosen, () => setSelected(new Set()))}<Button type="button" variant="quiet" size="sm" onClick={() => setSelected(new Set())}>Quitar selección</Button></div>
        </div>
      )}
      <p className={styles.muted} aria-live="polite">{visible.length === rows.length ? `${rows.length} registros` : `${visible.length} de ${rows.length} registros`}</p>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead>
            <tr>
              {selectable && (
                <th className={styles.selectCol} style={{ width: 44 }}>
                  <input type="checkbox" className={styles.check} aria-label="Elegir todos los visibles" checked={slice.length > 0 && slice.every((r) => selected.has(String(r.id)))}
                    onChange={(e) => setSelected((cur) => { const n = new Set(cur); for (const r of slice) { if (e.target.checked) n.add(String(r.id)); else n.delete(String(r.id)); } return n; })} />
                </th>
              )}
              {columns.map((c) => {
                const dir = sort?.key === c.key ? sort.dir : null;
                const Icon = dir === "asc" ? ArrowUp : dir === "desc" ? ArrowDown : ArrowUpDown;
                return (
                  <th key={c.key} className={c.type === "number" || c.type === "money" ? styles.num : undefined} aria-sort={dir === "asc" ? "ascending" : dir === "desc" ? "descending" : "none"}>
                    <button type="button" className={styles.sortBtn} onClick={() => toggleSort(c.key)}>{c.label} <Icon size={14} aria-hidden /></button>
                  </th>
                );
              })}
              {rowActions && <th><span className="sr-only">Acciones</span></th>}
            </tr>
          </thead>
          <tbody>
            {slice.length === 0 && <tr><td colSpan={columns.length + (selectable ? 1 : 0) + (rowActions ? 1 : 0)} className={styles.muted}>{empty}</td></tr>}
            {slice.map((r, i) => (
              <tr key={String(r.id ?? i)} data-selected={selected.has(String(r.id)) || undefined}>
                {selectable && (
                  <td className={styles.selectCol}><input type="checkbox" className={styles.check} aria-label={`Elegir ${String(r[columns[0].key] ?? "fila")}`} checked={selected.has(String(r.id))} onChange={() => toggle(String(r.id))} /></td>
                )}
                {columns.map((c, ci) => {
                  const text = display(c, r[c.key]);
                  const href = c.hrefKey ? r[c.hrefKey] : null;
                  const content = c.type === "badge" ? <span className={styles.badge} data-tone={c.toneOf?.(String(r[c.key])) ?? c.tones?.[String(r[c.key])]}>{text}</span> : breakable(text);
                  return (
                    <td key={c.key} data-label={c.label} data-primary={ci === 0 || undefined} className={c.type === "number" || c.type === "money" ? styles.num : undefined}>
                      {typeof href === "string" && href ? <Link href={href}>{content}</Link> : content}
                      {c.subKey && r[c.subKey] && <><br /><span className={styles.muted}>{String(r[c.subKey])}</span></>}
                    </td>
                  );
                })}
                {rowActions && <td className={styles.rowActions}>{rowActions(r)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className={styles.pager}>
          <Button type="button" variant="secondary" size="sm" disabled={current === 0} onClick={() => setPage(current - 1)}>Anterior</Button>
          <span className={styles.muted}>Página {current + 1} de {pages}</span>
          <Button type="button" variant="secondary" size="sm" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Siguiente</Button>
        </div>
      )}
    </div>
  );
}
