# Onza · Estructura del repo y ubicación canónica de archivos

Documento único de ubicaciones. Si cambia algo de lo que sigue, se cambia acá y en ningún otro lugar.

## Qué vive en el repo

| Qué | Dónde | Quién lo usa |
|---|---|---|
| Código de la app | `src/` | Next.js |
| Migraciones SQL y semillas | `supabase/migrations/`, `supabase/seed.sql` | Supabase, pruebas (PGlite), servidor de verificación |
| Pruebas | `tests/` (unidad e integración, PGlite), `tests/e2e/` (Playwright) | `npm test`, `npm run test:e2e` |
| Scripts | `scripts/{dev,db,deploy,demo,verify,audit,lib,local-shim}` | `npm run …` (ver `package.json`) |
| Despliegue | `wrangler.jsonc` (entornos `demo` y `production`), `wrangler.session.jsonc` + `cloudflare/session-worker.js` (desde una sesión de Claude Code, estáticos por KV), `config/demo.public.json`, `.github/workflows/deploy-demo.yml` | Camino único: `docs/operacion/publicar-main.md` |
| Desarrollo local | `scripts/dev/demo-local.mjs`, `scripts/local-shim/`, `supabase/config.toml` | `docs/desarrollo-local.md` |
| Auditoría de seguridad y escala | `scripts/audit/` (Postgres real aislado, concurrencia, migraciones, carga, secretos), `supabase/ops/` (operaciones que NO son migraciones), `docs/seguridad/auditoria.md`, `docs/operacion/runbook.md` | A mano; `scripts/audit/pg.mjs` explica el requisito (Postgres embebido fuera del repo) |
| Marca | `brand/svg/` (fuente de los SVG), `brand/fonts/` (Inter + licencia) | Runtime (copia en `public/brand/`) |
| Copia pública de marca y fuentes | `public/brand/`, `public/fonts/` | Runtime |
| Tokens de diseño | `design/tokens.json` → `design/tokens.css` (generado con `scripts/dev/generate-tokens.py`) | Estilos |
| Guía visual y galería antes/después | `docs/diseno/` (`guia-onza.md`, `galeria/`, `exploracion/`); capturas con `scripts/design/` | Diseño |
| Documentación vigente | `docs/` (producto en `docs/producto/blueprint.md`), `DIARIO.md`, `context.md`, `AGENTS.md`, `CLAUDE.md` | Personas y agentes |
| Capturas y evidencia de pruebas | Fuera del repo (las genera Playwright en `test-results/`, ignorado) | Se citan en `DIARIO.md` |

## Videos de acceso (los únicos que carga el runtime)

| Dispositivo | `/acceso` y `/equipo/acceso` cargan | Póster |
|---|---|---|
| iPhone y teléfonos Android | `public/access/access-mobile.mp4` (4,6 MB, 540×960) | `public/access/access-poster.jpg` |
| iPad (vertical y horizontal), iPadOS como Mac y escritorio | `public/access/access-horizontal.mp4` (1,5 MB, 1440×810) | `public/access/access-horizontal-poster.jpg` |
| Movimiento reducido o autoplay bloqueado | ninguno: solo el póster del dispositivo | ídem |

Un solo MP4 por carga. Ambos tienen el índice (`moov`) al inicio, así que empiezan a reproducirse sin esperar la descarga completa.

## Fuera del repo (no se versiona)

Originales de grabación, HTML de mockups aprobados, capturas de referencias de terceros, ZIP y PDF antiguos, transcripciones y capturas privadas. Se archivan en una carpeta local de archivo con un manifiesto de rutas originales, SHA-256 y motivo. Quien lo necesite lo pide al dueño del proyecto; no se suben al repo. Los bocetos y maquetas antiguos (`design/bocetos/`, `design/maquetas-v1/`) y `docs/evidence/` se retiraron en `d474420`; lo que estuvo versionado sigue en el historial de git.

## Generados e ignorados

`.next/`, `test-results/`, `playwright-report/`, `coverage/`, `*.tsbuildinfo` y `node_modules/` se regeneran con `npm run build`, `npm test` o `npm install`. Los archivos `.env*` locales se conservan y nunca se versionan; `.env.example` no contiene secretos.
