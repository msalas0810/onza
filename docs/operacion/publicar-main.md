# Publicar `main`: qué está listo y qué falta

Estado al 2026-12-03. **No se publicó nada en producción.** Este archivo es la entrega preparada para que una persona autorizada
decida. Verificá cada dato antes de actuar: variables y paneles cambian.

## Qué se publicaría

El `main` actual: el servicio de barra, con lo social apagado (`ONZA_SOCIAL` sin definir) y pagos `mock`.

Comprobado:

- CI completa en cada PR (checks, Supabase local con la noche cargada, build de Workers, seguridad).
- Contra una base **sin** 057 ni 059 (como la alojada), en el simulador: pedir, rechazar, aceptar, retirar y administrar funcionan sin
  errores. El empleado no ve «Agotados» (administración sí) y la hoja de rechazo no promete que el cliente vea el motivo.

- En la vista previa, contra `onza-dev` (`main` `1540f79`): un invitado pide y cancela; Mega Admin responde 404; sin violaciones de CSP.
  Ese entorno tiene lo social encendido.

No comprobado: este `main` alojado con sesiones de cliente y barra (faltan las variables `QA_*`), ni en un teléfono físico.

## Base de datos

| Migración | Qué habilita | Sin ella |
| --- | --- | --- |
| 057 `bar_availability` | El empleado agota y devuelve productos | No se le ofrece |
| 059 `order_cancel_note` | El cliente lee por qué la barra canceló | No se muestra ni se promete |
| 058 (solo `dev`) | «Nadie» oculta también ante amistades | Un «Estoy acá» ya compartido sigue visible |

Las tres son aditivas (R4): se pueden aplicar antes de publicar y el código anterior sigue funcionando. Antes: respaldo y
`npx supabase db push --linked --dry-run`. Aplicarlas lo decide una persona autorizada.

## Bloqueos exactos

**Cloudflare Workers** (workflow `Deploy Workers`, hoy se salta en cada push a `main`):

1. No existe la variable de repositorio `CLOUDFLARE_DEPLOY_ENABLED=true`. Crearla hace que **cada** push a `main` publique.
2. No existe la variable `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` que usa su build (sí está `NEXT_PUBLIC_SUPABASE_URL`).
3. Falta confirmar los secretos de cada Worker (`scripts/deploy/configure-workers-secrets.mjs`; la clave de retiro tiene que ser la
   misma del despliegue actual o los tickets abiertos no se leen). Ver PEN-017.

**Vercel** (`onza-demo.vercel.app`): `vercel.json` desactiva el despliegue por Git, así que sigue sirviendo código anterior
(`/juego` y `/interno` dan 404; `/design-system` está visible). Según `DIARIO.md`, apunta a una base atrasada (044): publicar el código
actual ahí exigiría poner esa base al día (045 en adelante), cosa que no revisé. Decidir si se retira o se actualiza.

**Antes de usuarios reales**, en cualquiera de los dos: proyecto Supabase de producción separado de `onza-dev` (PEN-016), rotar las
credenciales expuestas (PEN-025, PEN-051) y acuerdo de pagos (PEN-006). Con pagos `mock` no se cobra.

## Pasos, cuando se autorice (Workers, entorno `preview` primero)

1. Respaldo y aplicar 057 y 059.
2. Cargar variables y secretos del entorno `preview`.
3. Ejecutar `Deploy Workers` a mano con `target: preview` (requiere el paso 1 de los bloqueos).
4. `BASE=<url> EXPECT_COMMIT=<sha> node scripts/verify/preview.mjs`, con las variables `QA_*` para probar cliente y barra.
5. Recorrer `docs/demo-cinco-minutos.md` en un teléfono y una computadora. Recién entonces, `target: production`.

**Volver atrás:** publicar la versión anterior del Worker (`npx wrangler rollback --env <entorno>`). Las migraciones no se revierten.
