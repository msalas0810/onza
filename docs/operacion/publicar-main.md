# Publicar `main` (camino único)

**URL estable de la demo:** https://onza-branch-preview.onza.workers.dev. Sirve `main` contra la base `onza-dev`, con pagos de demostración (`PAYMENT_PROVIDER=mock`, `REAL_PAYMENTS_ENABLED=false`) y lo social apagado. Es una demo, no producción: no se cobra nada y no hay usuarios reales.

El nombre del Worker (`onza-branch-preview`) es histórico y se mantiene porque guarda los secretos de la app. En `wrangler.jsonc` es el entorno `demo`.

## Pasos

1. **PR a `main`** con CI en verde: `checks`, `supabase-integration`, `workers` y `security`.
2. **Migraciones primero.** Si el PR trae una migración (siempre aditiva, regla R4), se aplica a `onza-dev` **antes** de publicar el código:
   1. Respaldo de la base.
   2. `npx supabase db push --linked --dry-run`.
   3. Aplicar la migración.
   4. Confirmar con `list_migrations` o `select version from supabase_migrations.schema_migrations`.

   `main` nunca se adelanta a la base.
3. **Merge** (squash).
4. **Publicar.** Dos caminos equivalentes; los dos empiezan con `scripts/deploy/assert-demo.mjs`, que frena si no es `main`, si no apunta a `onza-dev` o si los pagos no son simulados.
   - **GitHub Actions:** `.github/workflows/deploy-demo.yml` corre en cada push a `main`. Necesita:
     - la variable de repositorio `DEV_PREVIEW_DEPLOY_ENABLED=true`;
     - el environment `branch-preview` con `main` permitido en *Deployment branches*;
     - los secrets `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID` en ese environment.

     **Hoy (7 dic 2026) GitHub lo rechaza:** «Branch "main" is not allowed to deploy to branch-preview due to environment protection rules». Hasta que alguien con permisos agregue `main` en *Settings → Environments → branch-preview → Deployment branches*, se publica con el camino de abajo.
   - **A mano o desde una sesión de Claude Code**, con `main` actualizado y sin cambios locales:

     ```sh
     git switch main && git pull
     npm run cf:deploy:demo           # wrangler con sesión de Cloudflare (npx wrangler login)
     npm run cf:deploy:demo:session   # detrás del proxy de una sesión de Claude Code: estáticos por KV
     ```

     En una sesión de Claude Code no hace falta ningún token: el script pone uno de relleno para wrangler y el proxy inyecta el real.

5. **Comprobar el commit publicado.** `curl -s https://onza-branch-preview.onza.workers.dev/api/health` tiene que devolver `"commit": "<SHA de main>"`. Si no coincide, no se publicó.
6. **Prueba de humo.** `BASE=https://onza-branch-preview.onza.workers.dev EXPECT_COMMIT=<sha> node scripts/verify/preview.mjs` recorre invitado, cliente, barra, pago simulado y cancelación. Las credenciales de prueba van por entorno (`QA_CUSTOMER_*`, `QA_STAFF_*`), nunca en el repo.
7. **Sincronizar `dev`:** PR `main → dev` (merge commit) con CI en verde.

**Volver atrás:** `npx wrangler rollback --env demo` publica la versión anterior del Worker. Las migraciones no se revierten: son aditivas y el código anterior sigue funcionando con ellas.

## Configuración del Worker (una vez, ya hecha)

- **Secretos:**
  - Se cargan con `node scripts/deploy/configure-workers-secrets.mjs --env demo --origin https://onza-branch-preview.onza.workers.dev`.
  - El Worker necesita `SUPABASE_SERVICE_ROLE_KEY`, `PICKUP_TOKEN_ENCRYPTION_KEY`, `PICKUP_TOKEN_KEY_VERSION`, `GOOGLE_CLIENT_ID` y `APP_ORIGIN`. Sin `APP_ORIGIN` todos los POST responden 403.
- **Variables públicas de compilación:** salen de `config/demo.public.json`, con la URL de `onza-dev` y su clave **publicable**. `scripts/deploy/load-public-env.mjs` rechaza claves secretas.
- **Correo de Auth (pendiente, PEN-015):**
  - Sin SMTP propio, Supabase solo entrega a direcciones del equipo y con límite por hora: el alta de cualquier otra persona falla con 400 `email_address_invalid` o 429.
  - Para arreglarlo:
    1. *Authentication → Emails → SMTP Settings*: un proveedor (Resend, Postmark o SES) con dominio verificado.
    2. Plantillas *Confirm signup* y *Reset password*: el enlace en formato `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=signup` (para recuperación, `type=recovery`). `{{ .RedirectTo }}` ya es `<origen>/auth/callback?next=<destino>`, que la app manda en el alta y en la recuperación. Con `token_hash`, el enlace sirve abierto en otro dispositivo; el `{{ .ConfirmationURL }}` por defecto (PKCE) solo sirve en el mismo navegador.
  - Este formato ya está probado en vivo (D-2026-12-07-03).
- **Supabase → Authentication → URL Configuration:** la URL estable tiene que estar en *Redirect URLs* (`https://onza-branch-preview.onza.workers.dev/**`). Sin eso, los enlaces de confirmación y de recuperación caen en la *Site URL*.

## Qué falta para cobrar o para producción

- **Pagos reales:** ver «Para cobrar de verdad hace falta» en [`../pagos-bac.md`](../pagos-bac.md).
- **Producción:**
  - proyecto Supabase separado de `onza-dev` (PEN-016);
  - dominio propio;
  - entorno `production` de `wrangler.jsonc` con `DEMO_MODE` apagado;
  - credenciales expuestas rotadas (PEN-025, PEN-051).
- AGENTS.md prohíbe lanzar producción con accesos de demo o pagos simulados.
- `deploy-workers.yml` (production) solo corre a mano y está bloqueado hasta entonces.

**Ramas remotas:** limpieza pendiente con comandos listos en [`ramas.md`](ramas.md).
