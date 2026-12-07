import { Compass, Gamepad2, Palette, Users } from "lucide-react";

/** Las cuatro secciones de Social. Se muestran en la barra inferior mientras se navega dentro de Social. */
export const SOCIAL_TABS = [
  { href: "/amigos", label: "Amigos", Icon: Users, match: /^\/(amigos|historias)(\/|$)/ },
  { href: "/bares", label: "Explorar", Icon: Compass, match: /^\/bares(\/|$)/ },
  { href: "/juego", label: "Juego", Icon: Gamepad2, match: /^\/(juego|ranking)(\/|$)/ },
  { href: "/avatar", label: "Avatar", Icon: Palette, match: /^\/(avatar|tienda)(\/|$)/ },
] as const;

/** Rutas que pertenecen a Social: aquí la barra inferior cambia a las cuatro secciones. */
export const SOCIAL_PATH = /^\/(amigos|historias|bares|juego|ranking|avatar|tienda)(\/|$)/;

/** Etapa visual del avatar según el nivel real (sin efecto en reglas ni puntos). */
export const STAGES = [
  { level: 1, name: "Inicial" }, { level: 3, name: "Básico" }, { level: 6, name: "Social activo" }, { level: 10, name: "Avanzado" }, { level: 15, name: "Legendario" },
] as const;
export const stageOf = (level: number) => STAGES.reduce((acc, s, i) => (level >= s.level ? i : acc), 0);
