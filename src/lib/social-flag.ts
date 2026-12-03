/**
 * Descubrimiento social (Amigos, Actividad, Juego, avatar, ranking, mapa de bares, historias y tienda del avatar). `main` es el
 * servicio de barra: queda apagado salvo `ONZA_SOCIAL=true`, que usa el desarrollo compartido (`dev`). El pedido con lugar en el
 * plano del local y los puntos de fidelización del local no dependen de esto.
 */
export const socialEnabled = (env: Record<string, string | undefined> = process.env) => env.ONZA_SOCIAL === "true";

const SOCIAL_PATH = /^\/(amigos|actividad|avatar|bares|historias|juego|ranking|tienda)(\/|$)|^\/api\/(social|game)(\/|$)/;

/** Rutas que no existen cuando lo social está apagado. */
export const isSocialPath = (pathname: string) => SOCIAL_PATH.test(pathname);
