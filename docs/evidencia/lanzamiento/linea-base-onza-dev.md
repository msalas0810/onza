# Línea base de `onza-dev` frente a `supabase/ops/launch-readiness.sql`

Corrida de solo lectura el 2026-12-17 (consulta equivalente a la del archivo, por el conector de Supabase de la sesión). `onza-dev` es una base de **demo**: que fallen estas filas es lo esperado y es justamente lo que separa a la demo de un proyecto comercial.

| # | Control | Esperado | Hay | OK |
| --- | --- | --- | --- | --- |
| 1 | `allow_scenarios` apagado | false | false | sí |
| 2 | `staff_password_login` apagado | false | **true** | no |
| 3 | `platform_mfa_optional` apagado | false | false | sí |
| 4 | `demo_enabled` apagado (bloqueo B1) | false | **true** | no |
| 5 | `accounts_required` encendido | true | **false** | no |
| 6 | Ningún pago no simulado | 0 | 0 | sí |
| 7 | Empresas `is_demo` | 0 | **3** | no |
| 8 | Locales visibles de empresas `is_demo` | 0 | **3** | no |
| 9 | Locales visibles sin empresa | 0 | 0 | sí |
| 10 | Cuentas de prueba (`@onza.test`, …) | 0 | **9** | no |
| 11 | Tablas de `public` sin RLS | 0 | 0 | sí |
| 12 | `pg_cron` con trabajos | ≥1 | **sin instalar** | no |
| 13 | Buckets públicos = `menu-photos`, `venue-images` | igual | igual | sí |
| 14 | Migraciones aplicadas | ≥65 | 77 | sí |

Otros datos leídos el mismo día: base de 25 MB, 38 pedidos, 5 locales (4 visibles), 4 empresas (3 `is_demo`); Storage con 8 objetos (225 kB) en `venue-images`; avisos de seguridad de Supabase: 20× «inicios de sesión anónimos permitidos» (intencional: invitados), 1× protección contra contraseñas filtradas apagada (PEN-048), 1× tabla con RLS y sin política, y 2× funciones `security definer` ejecutables por `anon`/`authenticated` (revisar con la lista completa del panel antes de lanzar).
`onza-dev` tiene aplicadas 77 migraciones; `main` trae 63 archivos hasta la 065. Las 14 de diferencia son las del POS y lo fiscal (`20261212…`, rama #56) que **no están en `main`**: hay que reconciliar la numeración antes de armar una base de producción desde cero (bloqueo B2).
