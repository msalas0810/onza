// Captura las pantallas de comparación por dirección y dispositivo. Uso:
//   node docs/diseno/brandbook/capture.mjs <carpeta de salida> [dirs] [screens] [themes]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = (() => { try { return require('playwright'); } catch { return require(process.env.PLAYWRIGHT_PATH ?? '/opt/node22/lib/node_modules/playwright'); } })();
import path from 'node:path'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] ?? path.join(here, 'capturas', 'tmp');
const dirs = (process.argv[3] ?? 'imprenta,consola,vaso').split(',');
const screens = (process.argv[4] ?? 'menu,ticket,barra').split(',');
const themes = (process.argv[5] ?? 'dark').split(',');
const devices = { m390: [390, 844, 2], tabV: [820, 1180, 1], tabH: [1180, 820, 1] };
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const errors = [];
for (const [dn, [w, h, dpr]] of Object.entries(devices)) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(String(e))); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
  for (const d of dirs) for (const s of screens) for (const t of themes) {
    await p.goto(`file://${here}/onza-brandbook.html#/screen/${d}/${s}?theme=${t}`); await p.reload();
    await p.waitForTimeout(150);
    await p.screenshot({ path: path.join(out, `${d}-${s}-${dn}-${t}.png`), fullPage: true });
  }
  await ctx.close();
}
await b.close();
console.log('errores de consola/página:', errors.length ? errors : 'ninguno');
