import Link from "next/link";
import { KeepActiveInView } from "./nav-scroll";

const LINKS = [
  { href: "/amigos", label: "Amigos" },
  { href: "/actividad", label: "Costa Rica" },
  { href: "/historias", label: "Drink Stories" },
  { href: "/bares", label: "Mapa de bares" },
  { href: "/ranking", label: "Ranking" },
  { href: "/juego", label: "Juego" },
  { href: "/avatar", label: "Mi avatar" },
  { href: "/tienda", label: "Tienda" },
] as const;

/** Navegación entre las secciones de Amigos y Juego. */
export function SocialNav({ current }: { current: (typeof LINKS)[number]["href"] }) {
  return (
    <nav className="sx-nav" aria-label="Secciones de Amigos y Juego">
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} aria-current={l.href === current ? "page" : undefined}>{l.label}</Link>
      ))}
      <KeepActiveInView />
    </nav>
  );
}

/** Etapa visual del avatar según el nivel real (sin efecto en reglas ni puntos). */
export const STAGES = [
  { level: 1, name: "Inicial" }, { level: 3, name: "Básico" }, { level: 6, name: "Social activo" }, { level: 10, name: "Avanzado" }, { level: 15, name: "Legendario" },
] as const;
export const stageOf = (level: number) => STAGES.reduce((acc, s, i) => (level >= s.level ? i : acc), 0);
