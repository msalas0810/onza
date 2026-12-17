/**
 * Piloto de recompensas: PRODUCTO DESACTIVADO por defecto. Solo existe si el despliegue pone `ONZA_REWARDS_PILOT=true` (desarrollo
 * local con `npm run demo:local -- --rewards`). Mientras esté apagado, sus páginas responden 404 desde el proxy y la demo publicada
 * lo rechaza (scripts/lib/demo-deploy.mjs). Las páginas son un prototipo con datos ficticios y sin base de datos: no hay nada que
 * proteger por sesión, pero tampoco nada que mostrar a clientes reales hasta que Backend entregue el contrato.
 */
export const rewardsPilotEnabled = (env: Record<string, string | undefined> = process.env) => env.ONZA_REWARDS_PILOT === "true";

const PILOT_PATH = /^\/recompensas(\/dueno)?\/?$/;

/** Rutas que no existen cuando el piloto está apagado. */
export const isRewardsPilotPath = (pathname: string) => PILOT_PATH.test(pathname);
