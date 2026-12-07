"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { NAV_GROUPS } from "../nav";
import {
  componentOf, exportJson, exportMarkdown, loadObservations, newId, saveObservations, selectorOf, snippetOf, STATUS_LABEL, STATUS_ORDER,
  type Observation, type ReviewStatus,
} from "./feedback";
import styles from "./review-studio.module.css";

const DEVICES = { escritorio: { label: "Escritorio", width: 1280 }, tableta: { label: "Tableta", width: 834 }, movil: { label: "Móvil", width: 390 } } as const;
type DeviceKey = keyof typeof DEVICES;
type Theme = "claro" | "oscuro";
type Mode = "navegar" | "senalar";
type Draft = { page: string; tag: string; component: string | null; selector: string; snippet: string };

const SECTIONS = [{ label: "Panel", href: "/admin", group: "Inicio" }, ...NAV_GROUPS.filter((g) => g.label !== "Inicio").flatMap((g) => g.items.map((i) => ({ label: i.label, href: i.href, group: g.label })))];
const ACTION_SELECTOR = "button, [role='button'], input[type='submit'], input[type='button']";
const SAFE_ZONE = "nav, header, th, [role='tablist'], [role='tab']";

/**
 * Modo de revisión visual: muestra las pantallas REALES del Mega Admin dentro de un marco, con dispositivo y tema,
 * y permite señalar cualquier elemento para dejar una observación. En modo «Navegar», los botones y formularios
 * no ejecutan acciones: así la revisión no cambia datos reales. Las observaciones viven solo en este navegador.
 */
export function ReviewStudio() {
  const frame = useRef<HTMLIFrameElement>(null);
  const modeRef = useRef<Mode>("navegar");
  const [href, setHref] = useState("/admin");
  const [currentPath, setCurrentPath] = useState("/admin");
  const [device, setDevice] = useState<DeviceKey>("escritorio");
  const [theme, setTheme] = useState<Theme>("claro");
  const [mode, setMode] = useState<Mode>("navegar");
  const [notice, setNotice] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [comment, setComment] = useState("");
  const [status, setStatus] = useState<ReviewStatus>("pendiente");
  const [observations, setObservations] = useState<Observation[]>([]);
  const [filter, setFilter] = useState<ReviewStatus | "todas">("todas");
  const [exportText, setExportText] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- lectura única del almacenamiento local al montar */
    setObservations(loadObservations());
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    modeRef.current = mode;
    if (mode === "navegar") clearHover();
  }, [mode]);

  const persist = useCallback((next: Observation[]) => {
    setObservations(next);
    saveObservations(next);
  }, []);

  /** Aplica el tema a la página dentro del marco (mismo origen) y la marca de dispositivo. */
  const applyTheme = useCallback((doc: Document, t: Theme) => {
    doc.documentElement.setAttribute("data-theme", t === "oscuro" ? "dark" : "light");
  }, []);

  useEffect(() => {
    const doc = frame.current?.contentDocument;
    if (doc) applyTheme(doc, theme);
  }, [theme, applyTheme]);

  const onFrameLoad = useCallback(() => {
    const win = frame.current?.contentWindow;
    const doc = frame.current?.contentDocument;
    if (!win || !doc) return;
    setCurrentPath(win.location.pathname);
    setNotice("");
    applyTheme(doc, theme);
    doc.addEventListener("click", (e) => onFrameClick(e, doc), true);
    doc.addEventListener("submit", (e) => {
      if (modeRef.current === "navegar") {
        e.preventDefault();
        setNotice("En revisión no se envían formularios: no cambian datos. Use «Señalar» para comentar el formulario.");
      }
    }, true);
    doc.addEventListener("mouseover", (e) => {
      if (modeRef.current !== "senalar") return;
      hoverOn(e.target as HTMLElement);
    }, true);
  // hoverOn y onFrameClick usan setState estable y refs; se recrean con cada carga de la página.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme, applyTheme]);

  function clearHover() {
    const doc = frame.current?.contentDocument;
    doc?.querySelectorAll<HTMLElement>("[data-review-hover]").forEach((el) => {
      el.style.outline = "";
      el.removeAttribute("data-review-hover");
    });
  }

  function hoverOn(el: HTMLElement) {
    clearHover();
    el.style.outline = "2px dashed var(--onza-brand-text, #888)";
    el.setAttribute("data-review-hover", "");
  }

  function onFrameClick(e: MouseEvent, doc: Document) {
    const target = e.target as HTMLElement;
    if (modeRef.current === "senalar") {
      e.preventDefault();
      e.stopPropagation();
      const win = doc.defaultView;
      setDraft({
        page: win?.location.pathname ?? "",
        tag: target.tagName.toLowerCase(),
        component: componentOf(target),
        selector: selectorOf(target),
        snippet: snippetOf(target),
      });
      setComment("");
      setStatus("pendiente");
      return;
    }
    const action = target.closest(ACTION_SELECTOR);
    if (action && !action.closest(SAFE_ZONE)) {
      e.preventDefault();
      e.stopPropagation();
      setNotice("En revisión los botones no ejecutan acciones. Active «Señalar» para comentar este elemento.");
    }
  }

  function saveDraft() {
    if (!draft || !comment.trim()) return;
    const item: Observation = {
      id: newId(),
      at: new Date().toISOString(),
      page: draft.page,
      device: DEVICES[device].label,
      theme: theme === "claro" ? "Claro" : "Oscuro",
      tag: draft.tag,
      component: draft.component,
      selector: draft.selector,
      snippet: draft.snippet,
      comment: comment.trim(),
      status,
    };
    persist([item, ...observations]);
    setDraft(null);
    setComment("");
  }

  function setItemStatus(id: string, next: ReviewStatus) {
    persist(observations.map((o) => (o.id === id ? { ...o, status: next } : o)));
  }

  function removeItem(id: string) {
    persist(observations.filter((o) => o.id !== id));
  }

  function download(name: string, text: string, type: string) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }

  const generatedAt = new Date().toISOString();
  const visible = filter === "todas" ? observations : observations.filter((o) => o.status === filter);
  const counts = Object.fromEntries(STATUS_ORDER.map((s) => [s, observations.filter((o) => o.status === s).length])) as Record<ReviewStatus, number>;
  const width = DEVICES[device].width;

  return (
    <div className={styles.root} data-theme-scope={theme}>
      <header className={styles.top}>
        <div>
          <strong>Revisión visual · Mega Admin</strong>
          <span className={styles.muted}> ruta {currentPath}</span>
        </div>
        <nav className={styles.row} aria-label="Dispositivo">
          {(Object.keys(DEVICES) as DeviceKey[]).map((d) => (
            <button key={d} type="button" className={styles.btn} aria-pressed={device === d} onClick={() => setDevice(d)}>{DEVICES[d].label} {DEVICES[d].width}</button>
          ))}
        </nav>
        <div className={styles.row}>
          <button type="button" className={styles.btn} aria-pressed={theme === "oscuro"} onClick={() => setTheme(theme === "claro" ? "oscuro" : "claro")}>
            Tema: {theme === "claro" ? "claro" : "oscuro"}
          </button>
          <button type="button" className={styles.btn} aria-pressed={mode === "senalar"} onClick={() => setMode(mode === "navegar" ? "senalar" : "navegar")}>
            {mode === "senalar" ? "Señalando: haga clic en un elemento" : "Señalar elemento"}
          </button>
          <Link className={styles.btn} href={currentPath} target="_blank">Abrir sola ↗</Link>
        </div>
      </header>

      <div className={styles.layout}>
        <aside className={styles.side} aria-label="Pantallas">
          {Array.from(new Set(SECTIONS.map((s) => s.group))).map((group) => (
            <div key={group} className={styles.group}>
              <p className={styles.groupLabel}>{group}</p>
              {SECTIONS.filter((s) => s.group === group).map((s) => (
                <button key={s.href} type="button" className={styles.navBtn} aria-current={currentPath === s.href ? "page" : undefined} onClick={() => setHref(s.href)}>
                  {s.label}
                </button>
              ))}
            </div>
          ))}
        </aside>

        <main className={styles.stage}>
          {notice && <p className={styles.notice} role="status">{notice}</p>}
          <div className={styles.frameWrap}>
            <iframe
              ref={frame}
              src={href}
              title={`Vista previa de ${currentPath}`}
              className={styles.frame}
              style={{ width: `min(${width}px, 100%)` }}
              onLoad={onFrameLoad}
            />
          </div>
          <p className={styles.muted}>
            Las acciones están desactivadas en este modo; la navegación por menús y pestañas sí funciona. Los datos mostrados son los reales de la base de desarrollo: no se modifican desde aquí.
          </p>
        </main>

        <section className={styles.panel} aria-label="Observaciones">
          <h2 className={styles.h2}>Observaciones</h2>
          {draft ? (
            <form className={styles.draft} onSubmit={(e) => { e.preventDefault(); saveDraft(); }}>
              <p className={styles.muted}>
                <strong>{draft.component ?? "Componente no identificado"}</strong><br />
                <code className={styles.code}>{draft.selector}</code><br />
                {draft.snippet && <>«{draft.snippet}»<br /></>}
                Página: <code className={styles.code}>{draft.page}</code>
              </p>
              <label className={styles.field}>
                <span>Qué no le gusta o qué cambiaría</span>
                <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={4} maxLength={800} required />
              </label>
              <label className={styles.field}>
                <span>Estado</span>
                <select value={status} onChange={(e) => setStatus(e.target.value as ReviewStatus)}>
                  {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                </select>
              </label>
              <div className={styles.row}>
                <button type="submit" className={styles.btnPrimary} disabled={!comment.trim()}>Guardar observación</button>
                <button type="button" className={styles.btn} onClick={() => setDraft(null)}>Cancelar</button>
              </div>
            </form>
          ) : (
            <p className={styles.muted}>{mode === "senalar" ? "Haga clic en el elemento de la vista previa." : "Active «Señalar elemento» y haga clic en cualquier parte de la pantalla."}</p>
          )}

          <div className={styles.row} role="group" aria-label="Filtrar por estado">
            {(["todas", ...STATUS_ORDER] as const).map((f) => (
              <button key={f} type="button" className={styles.btn} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                {f === "todas" ? `Todas (${observations.length})` : `${STATUS_LABEL[f]} (${counts[f]})`}
              </button>
            ))}
          </div>

          {ready && visible.length === 0 && <p className={styles.muted}>Sin observaciones{filter !== "todas" ? " en este estado" : ""}.</p>}
          <ul className={styles.list}>
            {visible.map((o) => (
              <li key={o.id} className={styles.item}>
                <p><strong>{o.comment}</strong></p>
                <p className={styles.muted}>
                  {o.component ?? "Componente no identificado"} · <code className={styles.code}>{o.page}</code> · {o.device} · {o.theme}
                </p>
                <div className={styles.row}>
                  <label className={styles.inline}><span className="sr-only">Estado</span>
                    <select value={o.status} onChange={(e) => setItemStatus(o.id, e.target.value as ReviewStatus)}>
                      {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                    </select>
                  </label>
                  <button type="button" className={styles.btn} onClick={() => setHref(o.page)}>Ir a la pantalla</button>
                  <button type="button" className={styles.btn} onClick={() => removeItem(o.id)}>Quitar</button>
                </div>
              </li>
            ))}
          </ul>

          <div className={styles.exports}>
            <h3 className={styles.h3}>Exportar</h3>
            <div className={styles.row}>
              <button type="button" className={styles.btn} onClick={() => setExportText(exportMarkdown(observations, { generatedAt }))}>Generar texto</button>
              <button type="button" className={styles.btn} onClick={() => download("observaciones-revision.md", exportMarkdown(observations, { generatedAt }), "text/markdown")}>Descargar .md</button>
              <button type="button" className={styles.btn} onClick={() => download("observaciones-revision.json", exportJson(observations, { generatedAt }), "application/json")}>Descargar .json</button>
            </div>
            {exportText && (
              <textarea className={styles.export} readOnly value={exportText} rows={12} aria-label="Texto de exportación" onFocus={(e) => e.currentTarget.select()} />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
