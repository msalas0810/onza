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

Después, quitar `CUSTOMER_EMAIL_LOGIN` de `onza-clientes-dev` en `wrangler.portales.jsonc` y republicar. Riesgo residual que la API de gestión no permite cerrar (falta el permiso `project_admin_write`): en Supabase → Authentication → Sign In / Providers, desactivar «Allow anonymous sign-ins» y «Allow new users to sign up». Con `accounts_required=true` los invitados anónimos no pueden hacer nada.

## Sandbox

Aislado en su propio proyecto (`pedidos`) y su propio Worker. La pantalla pública del sandbox es la misma que la definitiva (no menciona pruebas). Las cuentas con un clic viven en una página interna no enlazada, `/interno` (404 fuera del sandbox), y solo se abren con el **código de tester** (`SANDBOX_ACCESS_CODE`, secreto del Worker, mínimo 16 caracteres): sin código configurado no abre ningún rol; con código válido se entrega una cookie httpOnly firmada de 12 horas. No hay excepciones en los portales reales: allí `/api/demo-session` responde 404.
