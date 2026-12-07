# Modelo de acceso (auditado 2026-11-29)

Ocultar un botón no protege nada: cada permiso se decide en el servidor y se vuelve a comprobar en Supabase. Hay tres capas y cada una niega por defecto.

| Capa | Qué comprueba | Dónde |
| --- | --- | --- |
| Proxy | Ruta inventariada (si no está, 404), portal del despliegue (`ONZA_PORTAL`), 404 real para quien no es el operador en `/admin/*` y `/onza/*` | `src/proxy.ts`, `src/lib/platform/route-inventory.ts` |
| API / servidor | Origen permitido, ID token de Google verificado (firma, emisor, audiencia, vigencia, nonce propio, correo verificado), política del **portal del despliegue** y no la que pida el navegador | `src/app/api/auth/google`, `src/lib/auth/` |
| Supabase (RLS y funciones) | Sesión de Google **registrada por el servidor** (`private.google_sessions`), pertenencia al local o a la empresa, rol, operador único con MFA | migraciones 033–048 |

## Quién entra y a qué

| Persona | Cómo entra | Qué obtiene |
| --- | --- | --- |
| Invitado | «Entrar como invitado» (sesión anónima de Supabase, sin datos personales) | Explorar el menú, armar el carrito, pedir y seguir sus pedidos. Confirma mayoría de edad y condiciones al pedir. Sin premios, juego, amigos, tienda ni cuenta |
| Cliente | Cualquier cuenta de Google con correo verificado | Todo lo del invitado más premios, juego y amigos (con perfil completo). Ninguna función de equipo, empresa ni plataforma (sin membresía no hay permiso) |
| Empleado | Google, con correo ya autorizado (membresía de local o invitación pendiente) | Su local y solo funciones de empleado; no administración ni otros locales |
| Administrador de negocio | Google, con correo vinculado a la empresa | Solo los locales de su empresa; nunca otra empresa |
| Mega Admin | Google `admin.choliempresas@gmail.com`, nada más | Plataforma. Las operaciones sensibles piden TOTP verificado en los últimos 15 minutos |

El operador es **una sola fila** y su correo está fijado en la base (migración 048: índice único + `OPERATOR_EMAIL_FIXED`). `private.is_onza()` ya no acepta la membresía heredada con rol `onza`.

## Invitados (`GUEST_ORDERS=true`)

Modo definitivo de la pantalla del cliente: dos entradas, «Continuar con Google» y «Entrar como invitado». Se activa en tres lugares que deben coincidir: `GUEST_ORDERS=true` en el Worker de clientes, `ACCOUNTS_REQUIRED=true` (las demás áreas siguen exigiendo cuenta) y `private.configuration.accounts_required=false` en la base, que es la que decide de verdad (`guard_order_customer`). Sin `GUEST_ORDERS` rige el modo estricto: todos con cuenta.

- **Qué se les pide:** nada más que la declaración de mayoría de edad y de condiciones al pedir; la base la exige en cada pedido (`create_order`), no solo la pantalla.
- **Qué nunca pueden:** funciones de empleado, negocio o plataforma (el invitado es `authenticated` pero `is_anonymous`: todas las políticas y funciones lo excluyen), premios (exigen perfil) y las áreas de juego, amigos, tienda y cuenta (el proxy los lleva a Google).
- **Si se registran después:** al entrar con Google desde el portal de clientes, el servidor traslada los pedidos de la sesión anónima vigente a la cuenta nueva (`claim_guest_orders`, migración 049, solo rol de servicio; se niega a mover hacia personal, empresas o entre cuentas identificadas) y el navegador traslada el carrito. Un pedido trasladado antes de entregarse premia a la cuenta nueva.
- **Pagos:** Onza no cobra en línea; la pantalla dice «Pagás en el local. No pedimos tarjeta». La compra simulada de monedas (apagada por defecto) se rotula como simulación y aclara que no se cobra nada.

## Qué impide cada ataque

- Conocer una URL: lo que no es del portal o del rol da 404; sin sesión de Google registrada, las funciones responden `NOT_FOUND` o `NOT_AUTHORIZED`.
- Correo falso en el navegador: el servidor solo confía en el token firmado por Google; el correo del operador se compara con el de la cuenta de Auth y debe estar verificado.
- Cuenta creada por contraseña con el correo de otra persona: no tiene sesión de Google registrada; al entrar esa persona con Google, la cuenta se confirma y su contraseña se reemplaza por una aleatoria.
- Invitado anónimo de Supabase: es `authenticated` pero no es personal; las 29 tablas tienen RLS y no admiten escritura directa.

## Acceso por contraseña que queda y cómo se corta

Existe solo por los flags de `private.configuration` (migración 045), que únicamente pueden estar encendidos con `demo_enabled`. En `onza-dev` siguen encendidos hasta comprobar un inicio de sesión real con Google. Cuando funcione, **una sola sentencia** deja todo en solo-Google (reversible):

```sql
update private.configuration set staff_password_login=false, platform_mfa_optional=false where id;
-- Volver atrás si Google falla:
-- update private.configuration set staff_password_login=true, platform_mfa_optional=true where id;
```

(`CUSTOMER_EMAIL_LOGIN` ya no existe: el ingreso con correo o @usuario va por `/api/auth/password`, con límites en la base.) Riesgo residual que la API de gestión no permite cerrar (falta el permiso `project_admin_write`): en Supabase → Authentication → Sign In / Providers, desactivar «Allow anonymous sign-ins» y «Allow new users to sign up». Con `accounts_required=true` los invitados anónimos no pueden hacer nada.

## Sandbox

Aislado en su propio proyecto (`pedidos`) y su propio Worker. La pantalla pública del sandbox es la misma que la definitiva (no menciona pruebas). Las cuentas con un clic viven en una página interna no enlazada, `/interno` (404 fuera del sandbox), y solo se abren con el **código de tester** (`SANDBOX_ACCESS_CODE`, secreto del Worker, mínimo 16 caracteres): sin código configurado no abre ningún rol; con código válido se entrega una cookie httpOnly firmada de 12 horas. No hay excepciones en los portales reales: allí `/api/demo-session` responde 404.

## Endurecimiento del 2026-11-30 (migración 052, D-2026-11-30-09)

Resultado de la auditoría previa a activar el despliegue automático de la vista previa.

| Riesgo | Qué cambió | Dónde |
| --- | --- | --- |
| Mega Admin sin segundo factor en la demo | `platform_mfa_optional` retirado: toda acción sensible del operador exige TOTP o llave de los últimos 15 minutos, en cualquier entorno, y la guarda impide volver a encender el flag. Una sesión de **contraseña** de la demo de una cuenta con factor verificado solo es operador con `aal2`. Sin factor verificado conserva la lectura del panel y `/admin/seguridad` para activarlo (nadie queda fuera). Google no cambia | `supabase/migrations/202611300052_security_hardening.sql`, `tests/db/security-hardening.test.ts` |
| Catálogo de locales no publicados legible por cualquiera | Productos, categorías, mapas y puntos de entrega siguen la regla de `venues_read` (o el personal del local) | ídem |
| `rls_auto_enable()` ejecutable por anon (linter de Supabase) | Se revoca a los roles de la API; el event trigger sigue funcionando | ídem |
| CSP sin `script-src` ni `connect-src` | CSP completa: `default-src 'self'`; scripts solo propios y de Google Identity Services; conexiones solo al proyecto Supabase (https y wss) y a Google; marcos solo de Google. Se suman HSTS y `Cross-Origin-Opener-Policy: same-origin-allow-popups` | `src/lib/security-headers.ts`, `tests/lib/security-headers.test.ts` |
| Workflows que publican con un token de cuenta | Token solo en el paso de publicación (el build corre sin él), cerrojo de rama por job, environment propio por destino (`branch-preview` para la demo, `production`), `persist-credentials: false`; `deploy-demo` y `deploy-workers` solo desde `main`; la guarda previa verifica rama, base y que el entorno `demo` publique `onza-branch-preview` con pagos simulados y sin lo social | `.github/workflows/`, `scripts/lib/demo-deploy.mjs`, `tests/scripts/workflows-security.test.ts` |

Lo que sigue abierto y por qué:

- **`script-src` mantiene `'unsafe-inline'`.** Next inserta datos en línea y el layout tiene un script de tema. Quitarlo exige nonces por petición desde `src/proxy.ts`. Mitiga carga de scripts ajenos y exfiltración, no un XSS en línea.
- **Configuración de Auth de Supabase** (contraseña mínima 8, protección contra contraseñas filtradas, captcha para anónimos y registro): el token de la sesión puede leerla pero no escribirla (403). La cambia una persona en Dashboard → Authentication.
- **Contraseña del equipo en `onza-dev`** (`staff_password_login=true`): sigue encendida porque el acceso con Google todavía no se probó de punta a punta (PEN-046 de la otra rama). Apagarla deja sin acceso al equipo actual, que entra con contraseña. Decisión del dueño.
- **Token de Cloudflare**: no se puede limitar por Worker. La separación real exige secrets solo en el environment `branch-preview`, con su regla de ramas, y de preferencia una cuenta de Cloudflare aparte para las vistas previas.

### Rama única para publicar la vista previa (2026-12-01)

La demo (`onza-branch-preview`) solo se publica desde `main`, nunca desde una rama `claude/**`: con un prefijo, cualquier sesión de Claude Code podría publicar con el token de Cloudflare de la cuenta. El cerrojo está en tres sitios que deben coincidir: `on.push.branches` y el `if` del job `deploy` (workflow `deploy-demo.yml`), `DEMO_BRANCH` (guarda `scripts/deploy/assert-demo.mjs`, que corta antes de compilar) y la regla *Deployment branches* del environment `branch-preview` (solo `main`). Las dos primeras las fijan pruebas automáticas (`tests/scripts/demo-deploy.test.ts`); la tercera es configuración de GitHub y la comprueba una persona.
