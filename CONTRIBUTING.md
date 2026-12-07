# Colaborar entre dos desarrolladores

Hay **dos ramas permanentes** (https://github.com/msalas0810/onza):

- **`main`, la demo estable.** Lo que entra se publica en https://onza-branch-preview.onza.workers.dev (camino único: [`docs/operacion/publicar-main.md`](docs/operacion/publicar-main.md)). Solo entra por PR con CI en verde.
- **`dev`, desarrollo local y experimentos** (lo social, por ejemplo). Después de cada merge a `main` se abre un PR `main → dev` para que `dev` nunca quede atrás.

Ramas de trabajo `feat/<tarea>` o `fix/<problema>`: desde `main` si el cambio va a la demo, desde `dev` si es experimental. Un experimento que madura pasa a `main` en un PR propio, con migraciones aditivas. Hacé PRs pequeños y pedí revisión a la otra persona. No desarrollen ambos en la misma rama ni compartan `.env.local`. Cómo correrlo en tu máquina: [`docs/desarrollo-local.md`](docs/desarrollo-local.md).

Antes de cada PR: `npm ci`, `npm run check` y pruebas E2E que correspondan. Agregá migración nueva al cambiar datos o RLS, regenerá tipos y documentá el resultado real en `DIARIO.md`. Una vez compartidas, no editen migraciones ya aplicadas. El seed es para bases demo desechables.

Cada desarrollador usa el simulador (`npm run demo:local`), su propio Supabase local con Docker (`npm run db:start`) o un proyecto demo separado. No apunten pruebas/reset a una base compartida sin acordarlo. Los resets eliminan pedidos y usuarios locales; las fotos de Storage requieren su propio respaldo. No automaticen reset desde la web.

En GitHub conviene proteger `main`, requerir PR/revisión y los jobs `checks`, `supabase-integration` y `security`.

Commits por cambio coherente. Nunca agregar claves service_role, `.env.local`, credenciales bancarias, tarjetas, logs de tokens o sesiones de Playwright. `npm run format` usa el formateador fijado. Revisá el diff antes de guardar.
