"use client";
import Link from "next/link";
import { Compass, Home, RotateCcw, Sparkles, Trophy, User, Wine, Gift } from "lucide-react"
import { useEffect, type ReactNode } from "react"
import { AppProvider, TABS, useApp, type Screen, type Tab } from "./app-context"
import { PEOPLE, PLAYABLE, person } from "./data"
import { levelFor, unread } from "./store"
import { BarScreen, CartSheet, PresenceScreen } from "./screen-bar"
import { AddDrinkSheet, DrinksScreen, ShareNightSheet } from "./screen-drinks";
import { BarsScreen, ExploreScreen } from "./screen-explore"
import { GiftFlow, GiftView, GiftsScreen, PersonSheet } from "./screen-gift"
import { CommentsSheet, HomeScreen, NotificationsScreen, PlanNewScreen, PlanScreen, PlansScreen, StoryComposer, StoryViewer } from "./screen-home"
import { CoinsScreen, EditorScreen, EvolutionScreen, PrivacyScreen, ProfileScreen, ShopScreen, UserScreen } from "./screen-profile"
import { AchievementsScreen, RankingsScreen, WalletScreen } from "./screen-rankings"
import { PersonAvatar, Sheet } from "./ui"
import "./social.css";

const NAV: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: "home", label: "Inicio", icon: <Home size={22} /> }, { id: "explore", label: "Explorar", icon: <Compass size={22} /> }, { id: "bars", label: "Bares", icon: <Wine size={22} /> },
  { id: "rankings", label: "Rankings", icon: <Trophy size={22} /> }, { id: "profile", label: "Perfil", icon: <User size={22} /> },
];

function ScreenView({ s }: { s: Screen }) {
  switch (s.n) {
    case "home": return <HomeScreen />;
    case "explore": return <ExploreScreen />;
    case "bars": return <BarsScreen />;
    case "rankings": return <RankingsScreen />;
    case "profile": return <ProfileScreen />;
    case "bar": return <BarScreen param={s.p ?? ""} />;
    case "presence": return <PresenceScreen barId={s.p ?? ""} />;
    case "notifications": return <NotificationsScreen />;
    case "plans": return <PlansScreen />;
    case "plan": return <PlanScreen id={s.p ?? ""} />;
    case "planNew": return <PlanNewScreen pre={s.p} />;
    case "gifts": return <GiftsScreen />;
    case "wallet": return <WalletScreen />;
    case "editor": return <EditorScreen />;
    case "evolution": return <EvolutionScreen />;
    case "shop": return <ShopScreen />;
    case "coins": return <CoinsScreen />;
    case "user": return <UserScreen id={s.p ?? ""} />;
    case "achievements": return <AchievementsScreen />;
    case "privacy": return <PrivacyScreen />;
    case "drinks": return <DrinksScreen />;
  }
}

function Panes() {
  const { tab } = useApp();
  return <>{TABS.map((t) => <Pane key={t} t={t} active={t === tab} />)}</>;
}
function Pane({ t, active }: { t: Tab; active: boolean }) {
  const { stacks: all } = useApp();
  // Cada pestaña conserva su pila montada: al volver, el mapa, el scroll y los formularios siguen como estaban.
  const stacks = all[t];
  return (
    <div className="sp-pane" data-active={active} inert={!active} aria-hidden={!active}>
      {stacks.map((s, i) => (
        <div key={`${i}-${s.n}-${s.p ?? ""}`} className={`sp-view ${i === stacks.length - 1 ? "sp-enter" : ""}`} data-top={i === stacks.length - 1} inert={i !== stacks.length - 1} aria-hidden={i !== stacks.length - 1}>
          <ScreenView s={s} />
        </div>
      ))}
    </div>
  );
}

function Overlays() {
  const { overlays, close } = useApp();
  const o = overlays[overlays.length - 1];
  if (!o) return null;
  switch (o.k) {
    case "story": return <StoryViewer id={o.id} onClose={close} />;
    case "gift": return <GiftFlow to={o.to} barId={o.barId} onClose={close} />;
    case "person": return <PersonSheet id={o.id} barId={o.barId} onClose={close} />;
    case "comments": return <CommentsSheet postId={o.postId} onClose={close} />;
    case "storyNew": return <StoryComposer onClose={close} />;
    case "cart": return <CartSheet onClose={close} />;
    case "giftView": return <GiftView id={o.id} onClose={close} />;
    case "switch": return <SwitchSheet onClose={close} />;
    case "addDrink": return <AddDrinkSheet editId={o.editId} planId={o.planId} onClose={close} />;
    case "shareNight": return <ShareNightSheet onClose={close} />;
    default: return null;
  }
}

function SwitchSheet({ onClose }: { onClose: () => void }) {
  const { state, dispatch, toast } = useApp();
  const row = (id: string) => {
    const pend = state.gifts.filter((g) => g.to === id && g.status === "pending").length;
    return (
      <li key={id}><button className="sp-menu-row" aria-current={state.me === id} data-on={state.me === id} onClick={() => { dispatch({ t: "switch", id }); toast(`Ahora estás viendo como ${person(id).name.split(" ")[0]}`, "info"); }}>
        <PersonAvatar id={id} size={44} />
        <span className="sp-grow"><strong>{person(id).name}</strong><span className="sp-muted sp-sm block">Nivel {levelFor(state.users[id])}{state.users[id].checkIn ? ` · en ${state.users[id].checkIn!.barId.replace(/-/g, " ")}` : ""}{!person(id).ageVerified ? " · edad sin verificar" : ""}</span></span>
        {pend > 0 && <span className="sp-pill sp-pill-warn"><Gift size={12} aria-hidden="true" />{pend}</span>}
        {state.me === id && <span className="sp-pill sp-pill-ok">Activo</span>}
      </button></li>
    );
  };
  return (
    <Sheet open onClose={onClose} title="Cambiar de usuario" tall>
      <p className="sp-muted sp-sm">Solo para la demo: mirá la misma app desde otra cuenta ficticia, por ejemplo para aceptar un trago que enviaste.</p>
      <h3 className="sp-h3">Cuentas principales</h3><ul className="sp-list">{PLAYABLE.map(row)}</ul>
      <h3 className="sp-h3">Otras personas</h3><ul className="sp-list">{PEOPLE.filter((p) => !(PLAYABLE as readonly string[]).includes(p.id)).map((p) => row(p.id))}</ul>
    </Sheet>
  );
}

function Celebration() {
  const { celebration, clearCelebration, go, setTab } = useApp();
  useEffect(() => {
    if (!celebration) return;
    const t = window.setTimeout(clearCelebration, 3800);
    return () => window.clearTimeout(t);
  }, [celebration, clearCelebration]);
  if (!celebration) return null;
  return (
    <div className="sp-celebrate" role="alertdialog" aria-labelledby="sp-cel-t" data-kind={celebration.kind}>
      <div className="sp-celebrate-c">
        <div className="sp-burst" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <i key={i} style={{ ["--i" as string]: i }} />)}<Sparkles size={34} /></div>
        <h2 id="sp-cel-t" className="sp-h1">{celebration.title}</h2>
        <p className="sp-muted">{celebration.sub}</p>
        <div className="sp-row sp-center">
          {celebration.kind === "level" && <button className="sp-btn" onClick={() => { clearCelebration(); setTab("profile"); go("evolution"); }}>Ver mi evolución</button>}
          {celebration.kind === "unlock" && <button className="sp-btn" onClick={() => { clearCelebration(); setTab("explore"); }}>Ver en el mapa</button>}
          <button className="sp-btn sp-btn-ghost" onClick={clearCelebration}>Seguir</button>
        </div>
      </div>
    </div>
  );
}

function Shell() {
  const { state, tab, setTab, toasts, open, dispatch, toast } = useApp();
  const n = unread(state);
  return (
    <div className="sp-root" data-testid="social-preview">
      <aside className="sp-side" aria-label="Acerca de la maqueta">
        <h1 className="sp-side-t">ONZA Social</h1>
        <p className="sp-muted">Preview interactivo. Todo es ficticio: no toca la base real, ni pagos, ni pedidos, ni cashback.</p>
        <h2 className="sp-h3">Mirar como</h2>
        <ul className="sp-list sp-list-tight">{PLAYABLE.map((id) => <li key={id}><button className="sp-menu-row" data-on={state.me === id} aria-pressed={state.me === id} onClick={() => dispatch({ t: "switch", id })}><PersonAvatar id={id} size={36} /><span className="sp-grow">{person(id).name}</span></button></li>)}</ul>
        <button className="sp-btn sp-btn-ghost sp-btn-sm" onClick={() => { dispatch({ t: "reset" }); toast("Demo reiniciada", "info"); }}><RotateCcw size={16} aria-hidden="true" />Reiniciar demo</button>
        <p className="sp-muted sp-xs">Probá: enviá un trago desde Casa Selva (Bares → Presentes), cambiá a la persona que lo recibe, aceptalo y mirá cómo cambian los saldos y el ranking.</p>
      </aside>
      <div className="sp-phone">
        <div className="sp-demo-strip"><Link className="sp-strip-b sp-strip-back" href="/" aria-label="Volver a ONZA, explorar y pedir">‹ ONZA</Link><span><i aria-hidden="true" />Social · datos de ejemplo</span>
          <button className="sp-strip-b" onClick={() => open({ k: "switch" })} aria-label={`Viendo como ${person(state.me).name}. Cambiar de usuario`}>Como {person(state.me).name.split(" ")[0]} ▾</button></div>
        <div className="sp-panes" id="sp-main"><Panes /></div>
        <nav className="sp-nav" aria-label="Navegación principal">
          {NAV.map((x) => (
            <button key={x.id} className="sp-nav-b" data-on={tab === x.id} aria-current={tab === x.id ? "page" : undefined} onClick={() => setTab(x.id)}>
              <span className="sp-nav-i" aria-hidden="true">{x.icon}</span><span>{x.label}</span>
              {x.id === "home" && n > 0 && <span className="sp-nav-dot" aria-label={`${n} notificaciones`}>{n}</span>}
            </button>
          ))}
        </nav>
        <Overlays />
        <Celebration />
        <div className="sp-toasts" role="status" aria-live="polite">{toasts.map((t) => <p key={t.id} className="sp-toast" data-tone={t.tone}>{t.text}</p>)}</div>
      </div>
    </div>
  );
}

export function SocialApp() {
  return <AppProvider><Shell /></AppProvider>;
}
