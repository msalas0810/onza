"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import { bar } from "./data"
import { EARN, STAGES, STORAGE_KEY, initState, levelOf, loadState, reduce, stageOf, type Action, type State } from "./store"

// Almacén externo: el servidor y la hidratación usan el estado semilla; el cliente lo reemplaza por el guardado en localStorage.
const SERVER_STATE = initState();
let current: State | null = null;
const listeners = new Set<() => void>();
function snapshot(): State {
  if (!current) {
    let raw: string | null = null;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch { /* almacenamiento bloqueado: se usa memoria */ }
    current = loadState(raw);
  }
  return current;
}
function dispatchAction(a: Action) {
  const next = reduce(snapshot(), a);
  if (next === current) return;
  current = next;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* sin persistencia */ }
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };

export type Tab = "home" | "explore" | "bars" | "rankings" | "profile";
export const TABS: Tab[] = ["home", "explore", "bars", "rankings", "profile"];
export type ScreenName = Tab | "bar" | "presence" | "notifications" | "plans" | "plan" | "planNew" | "gifts" | "wallet" | "editor" | "evolution" | "shop" | "coins" | "user" | "achievements" | "privacy" | "drinks";
export type Screen = { n: ScreenName; p?: string };
export type Overlay =
  | { k: "story"; id: string } | { k: "gift"; to: string; barId: string } | { k: "person"; id: string; barId?: string } | { k: "switch" }
  | { k: "comments"; postId: string } | { k: "storyNew" } | { k: "cart" } | { k: "giftView"; id: string } | { k: "code"; id: string } | { k: "addDrink"; editId?: string; planId?: string } | { k: "shareNight" };
export type Toast = { id: number; text: string; tone?: "ok" | "info" };
export type Celebration = { kind: "unlock" | "level"; title: string; sub: string; barId?: string };

type Ctx = {
  celebration: Celebration | null; clearCelebration: () => void;
  state: State; dispatch: (a: Action) => void; toast: (text: string, tone?: Toast["tone"]) => void; toasts: Toast[];
  tab: Tab; stack: Screen[]; stacks: Record<Tab, Screen[]>; push: (s: Screen) => void; pop: () => void; setTab: (t: Tab) => void; go: (n: ScreenName, p?: string) => void; resetNav: () => void;
  overlays: Overlay[]; open: (o: Overlay) => void; close: () => void; closeAll: () => void;
  /** Abre la pantalla que corresponde a una notificación. */
  openRef: (kind: string, ref?: string, barId?: string) => void;
};
const C = createContext<Ctx | null>(null);
export const useApp = () => {
  const v = useContext(C);
  if (!v) throw new Error("useApp fuera de AppProvider");
  return v;
};

export function AppProvider({ children }: { children: ReactNode }) {
  const state = useSyncExternalStore(subscribe, snapshot, () => SERVER_STATE);
  const [tab, setTabState] = useState<Tab>("home");
  const [stacks, setStacks] = useState<Record<Tab, Screen[]>>({ home: [{ n: "home" }], explore: [{ n: "explore" }], bars: [{ n: "bars" }], rankings: [{ n: "rankings" }], profile: [{ n: "profile" }] });
  const [overlays, setOverlays] = useState<Overlay[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [celebration, setCelebration] = useState<Celebration | null>(null);
  const seq = useRef(0);

  const toast = useCallback((text: string, tone: Toast["tone"] = "ok") => {
    const id = ++seq.current;
    setToasts((t) => [...t.slice(-2), { id, text, tone }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3600);
  }, []);
  const stack = stacks[tab];
  const push = useCallback((s: Screen) => setStacks((m) => ({ ...m, [tab]: [...m[tab], s] })), [tab]);
  const pop = useCallback(() => setStacks((m) => (m[tab].length > 1 ? { ...m, [tab]: m[tab].slice(0, -1) } : m)), [tab]);
  const setTab = useCallback((t: Tab) => {
    // Tocar la pestaña activa vuelve a su raíz; cambiar de pestaña conserva la pila de cada una.
    setStacks((m) => (t === tab ? { ...m, [t]: [m[t][0]] } : m));
    setTabState(t);
    setOverlays([]);
  }, [tab]);
  const go = useCallback((n: ScreenName, p?: string) => push({ n, p }), [push]);
  const resetNav = useCallback(() => {
    setStacks({ home: [{ n: "home" }], explore: [{ n: "explore" }], bars: [{ n: "bars" }], rankings: [{ n: "rankings" }], profile: [{ n: "profile" }] });
    setOverlays([]);
    setTabState("home");
  }, []);
  const open = useCallback((o: Overlay) => setOverlays((l) => [...l, o]), []);
  const close = useCallback(() => setOverlays((l) => l.slice(0, -1)), []);
  const closeAll = useCallback(() => setOverlays([]), []);

  const dispatch = useCallback((a: Action) => {
    const before = snapshot();
    dispatchAction(a);
    const after = snapshot();
    const meId = after.me;
    if (before.me === meId && before !== after) {
      const lb = levelOf(before.users[meId].xp.all), la = levelOf(after.users[meId].xp.all);
      const unlocked = after.users[meId].visited.find((v) => !before.users[meId].visited.includes(v));
      if (unlocked) setCelebration({ kind: "unlock", title: "¡Bar desbloqueado!", sub: `${bar(unlocked).name} · +${EARN.unlock} XP`, barId: unlocked });
      else if (la > lb) setCelebration({ kind: "level", title: `¡Nivel ${la}!`, sub: stageOf(la) > stageOf(lb) ? `Tu avatar evolucionó a «${STAGES[stageOf(la)].name}»` : "Seguí explorando y compartiendo" });
    }
    if (a.t === "switch" || a.t === "reset") resetNav();
    // Simulación: la otra persona acepta la solicitud unos segundos después.
    if (a.t === "friendRequest") {
      const me = snapshot().me;
      const req = snapshot().requests.find((r) => r.from === me && r.to === a.to && r.status === "pending");
      if (req) window.setTimeout(() => { if (snapshot().me === me) { dispatchAction({ t: "npcAccept", id: req.id }); } }, 3200);
    }
  }, [resetNav]);

  const openRef = useCallback((kind: string, ref?: string, barId?: string) => {
    setOverlays([]);
    const to = (t: Tab, s: Screen) => { setTabState(t); setStacks((m) => ({ ...m, [t]: [...m[t], s] })); }; // se apila: «Volver» regresa a donde estabas
    if (kind === "gift" && ref) setOverlays([{ k: "giftView", id: ref }]);
    else if (kind === "friend-arrived" && barId) to("bars", { n: "bar", p: barId });
    else if (kind === "unlock" && barId) to("explore", { n: "bar", p: barId });
    else if (kind === "plan" && ref) to("home", { n: "plan", p: ref });
    else if (kind === "rank") setTabState("rankings");
    else if (kind === "levelup") to("profile", { n: "evolution" });
    else if (kind === "coins") to("profile", { n: "wallet" });
    else if (kind === "achievement") to("profile", { n: "achievements" });
    else if (kind === "friend-request" && ref) to("profile", { n: "user", p: state.requests.find((r) => r.id === ref)?.from ?? ref });
    else if (kind === "delivered" && ref) setOverlays([{ k: "giftView", id: ref }]);
  }, [state.requests]);

  // Al cerrar una hoja con Escape (Radix) o recargar, el estado de navegación se conserva en memoria; los datos, en localStorage.
  useEffect(() => { document.documentElement.dataset.spPreview = "1"; return () => { delete document.documentElement.dataset.spPreview; }; }, []);

  const clearCelebration = useCallback(() => setCelebration(null), []);
  const value = useMemo<Ctx>(() => ({ celebration, clearCelebration, state, dispatch, toast, toasts, tab, stack, stacks, push, pop, setTab, go, resetNav, overlays, open, close, closeAll, openRef }),
    [celebration, clearCelebration, state, dispatch, toast, toasts, tab, stack, stacks, push, pop, setTab, go, resetNav, overlays, open, close, closeAll, openRef]);
  return <C.Provider value={value}>{children}</C.Provider>;
}
