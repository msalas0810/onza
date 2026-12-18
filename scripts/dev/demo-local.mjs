// Demo local en un comando, sin Docker ni Supabase: el servidor de verificación (scripts/local-shim: migraciones reales sobre
// PGlite, datos ficticios y pagos simulados) + la app apuntando a él. Datos limpios en cada arranque.
//
// Uso:
//   npm run demo:local              desarrollo en http://127.0.0.1:3100
//   npm run demo:local -- --prod    compilada (más rápida, sin avisos de desarrollo)
//   npm run demo:local -- --lan     compilada y abierta a la red local, para usar un teléfono y una computadora a la vez
//   npm run demo:local -- --scenarios  permite simular rechazos y cobros sin respuesta (para `npm run test:shift:local`)
//   npm run demo:local -- --social     enciende Amigos, Actividad y Juego (apagados en el servicio de barra)
//   npm run demo:local -- --rewards    enciende el piloto de recompensas en /recompensas (prototipo con datos ficticios; apagado por defecto)
//   Opcional: PORT=3200 SHIM_PORT=54322, DEMO_HOST=<ip> (con --lan, si la detección elige otra interfaz)
//
// NO es Supabase: el canal en vivo solo avisa que hubo cambios, el Storage es mínimo y cualquier contraseña entra. Por eso
// `--lan` es solo para una red de confianza y datos ficticios.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import net from "node:net";
import { networkInterfaces } from "node:os";

const args = new Set(process.argv.slice(2));
const LAN = args.has("--lan");
const PROD = LAN || args.has("--prod");
const APP_PORT = Number(process.env.PORT ?? 3100);
const SHIM_PORT = Number(process.env.SHIM_PORT ?? 54321);
/** Código fijo de la puerta de pruebas (/interno). Solo existe en este demo local con datos ficticios. */
const ACCESS_CODE = "onza-demo-local-2026";
const children = [];
const stopChildren = () => {
  for (const child of children) child.kill("SIGTERM"); // sin procesos huérfanos
};
const fail = (message) => {
  console.error(`\n✗ ${message}\n`);
  stopChildren();
  process.exit(1);
};

/** Primera IPv4 privada de la máquina (la que ve un teléfono en el mismo Wi-Fi). */
function lanAddress() {
  const found = Object.entries(networkInterfaces())
    .filter(([name]) => !/loopback|vethernet|virtualbox|vmware|docker|wsl/i.test(name))
    .flatMap(([, list]) => list ?? [])
    .filter((i) => i.family === "IPv4" && !i.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address));
  return found[0]?.address;
}

if (!existsSync("node_modules/next") || !existsSync("node_modules/@electric-sql/pglite"))
  fail("Faltan dependencias. Corré `npm ci` (Node 24, ver .nvmrc) y volvé a intentar.");

const HOST = LAN ? (process.env.DEMO_HOST ?? lanAddress()) : "127.0.0.1";
if (!HOST) fail("No encontré una dirección de red local. Conectate a una red o indicala con DEMO_HOST=<ip>.");
const BIND = LAN ? "0.0.0.0" : "127.0.0.1";

const canListen = (port) =>
  new Promise((resolve) => {
    const server = net.createServer().once("error", () => resolve(false));
    server.listen(port, BIND, () => server.close(() => resolve(true)));
  });
const answers = (port) =>
  new Promise((resolve) => {
    const socket = net.connect({ port, host: "127.0.0.1" }, () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
  });
// En Windows se puede abrir 0.0.0.0 aunque otro demo ya atienda en 127.0.0.1 (y «localhost» seguiría mostrando el viejo):
// además de poder abrir el puerto, nadie tiene que estar contestando en él.
const free = async (port) => !(await answers(port)) && (await canListen(port));
// La sugerencia repite las opciones usadas y va en la sintaxis de esta terminal.
const again = `npm run demo:local${args.size ? ` -- ${[...args].join(" ")}` : ""}`;
const otherPorts = process.platform === "win32" ? `$env:PORT=3200; $env:SHIM_PORT=54322; ${again}` : `PORT=3200 SHIM_PORT=54322 ${again}`;
for (const [port, what] of [
  [SHIM_PORT, "el servidor de verificación"],
  [APP_PORT, "la app"],
])
  if (!(await free(port)))
    fail(`El puerto ${port} (${what}) ya está en uso: ¿otro demo o \`next dev\` abierto? Cerralo, o elegí otros puertos:\n  ${otherPorts}`);

const APP = `http://${HOST}:${APP_PORT}`;
const SHIM = `http://${HOST}:${SHIM_PORT}`;
const appEnv = {
  NEXT_PUBLIC_SUPABASE_URL: SHIM,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "local-shim-publishable",
  SUPABASE_SERVICE_ROLE_KEY: "local-shim-service-role",
  APP_ORIGIN: APP,
  DEMO_MODE: "true",
  PAYMENT_PROVIDER: "mock",
  REAL_PAYMENTS_ENABLED: "false",
  ACCOUNTS_REQUIRED: "true",
  ENABLE_DESIGN_SYSTEM: "true",
  ...(args.has("--scenarios") ? { ENABLE_PAYMENT_SCENARIOS: "true" } : {}),
  ...(args.has("--social") ? { ONZA_SOCIAL: "true" } : {}),
  ...(args.has("--rewards") ? { ONZA_REWARDS_PILOT: "true" } : {}),
  // Clave fija SOLO para este demo local con datos ficticios; nunca para un entorno compartido.
  PICKUP_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
  // Un clic por rol en /interno: el acceso del personal publicado es solo con Google, que no existe en local.
  ONZA_ENV: "sandbox",
  DEMO_LOGIN_ENABLED: "true",
  SANDBOX_ACCESS_CODE: ACCESS_CODE,
  DEMO_CUSTOMER_EMAIL: "maria@correo.demo",
  DEMO_CUSTOMER_PASSWORD: "demo-local",
  DEMO_BARTENDER_EMAIL: "jorge@equipo.demo",
  DEMO_BARTENDER_PASSWORD: "demo-local",
  DEMO_ADMIN_EMAIL: "ana@equipo.demo",
  DEMO_ADMIN_PASSWORD: "demo-local",
};

const run = (command, commandArgs, env) => {
  const child = spawn(command, commandArgs, { stdio: ["ignore", "inherit", "inherit"], env: { ...process.env, ...env } });
  children.push(child);
  child.on("exit", (code) => {
    if (code) fail(`${commandArgs[0]} terminó con código ${code}. Next permite un solo \`next dev\` por carpeta: si hay otro abierto, cerralo.`);
  });
  return child;
};
const stop = () => {
  stopChildren();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);

run(process.execPath, ["scripts/local-shim/index.mjs"], { SHIM_PORT: String(SHIM_PORT), SHIM_HOST: BIND });
// Las migraciones sobre PGlite tardan; sin el servidor la app arrancaría contra nada.
let shimUp = false;
for (let i = 0; i < 240 && !shimUp; i++) {
  shimUp = !(await free(SHIM_PORT));
  if (!shimUp) await new Promise((r) => setTimeout(r, 500));
}
if (!shimUp) fail(`El servidor de verificación no respondió en el puerto ${SHIM_PORT} después de dos minutos.`);

const next = "node_modules/next/dist/bin/next";
if (PROD) {
  // Las NEXT_PUBLIC_* se fijan al compilar, así que se compila con las direcciones de este demo.
  const code = await new Promise((resolve) => run(process.execPath, [next, "build"], appEnv).on("exit", resolve));
  if (code !== 0) fail("La compilación falló.");
  run(process.execPath, [next, "start", "--hostname", BIND, "-p", String(APP_PORT)], appEnv);
} else run(process.execPath, [next, "dev", "--hostname", BIND, "-p", String(APP_PORT)], appEnv);

console.log(`
Onza demo local (datos ficticios, pagos simulados).

  Entrar por rol   ${APP}/interno      código: ${ACCESS_CODE}
  Cliente          ${APP}/acceso       maria@correo.demo + cualquier contraseña de 8 o más
                   (también sofia@, tomas@, valeria@, diego@correo.demo)
  Picnic, Mesa 7   ${APP}/v/picnic?spot=50000000-0000-4000-8000-000000000007
${LAN ? "\n  Red local: abrí las MISMAS direcciones en el teléfono. La cámara no funciona sin https: usá el código de retiro.\n" : ""}
Ctrl+C para detener.
`);
