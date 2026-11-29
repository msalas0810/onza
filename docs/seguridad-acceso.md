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
| Cliente | Cualquier cuenta de Google con correo verificado | Pedir, retirar, juego. Ninguna función de equipo, empresa ni plataforma (sin membresía no hay permiso) |
| Empleado | Google, con correo ya autorizado (membresía de local o invitación pendiente) | Su local y solo funciones de empleado; no administración ni otros locales |
| Administrador de negocio | Google, con correo vinculado a la empresa | Solo los locales de su empresa; nunca otra empresa |
| Mega Admin | Google `admin.choliempresas@gmail.com`, nada más | Plataforma. Las operaciones sensibles piden TOTP verificado en los últimos 15 minutos |

El operador es **una sola fila** y su correo está fijado en la base (migración 048: índice único + `OPERATOR_EMAIL_FIXED`). `private.is_onza()` ya no acepta la membresía heredada con rol `onza`.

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

Aislado en su propio proyecto (`pedidos`) y su propio Worker. Las cuentas con un clic solo se abren con el **código de tester** (`SANDBOX_ACCESS_CODE`, secreto del Worker, mínimo 16 caracteres): sin código configurado no abre ningún rol; con código válido se entrega una cookie httpOnly firmada de 12 horas. No hay excepciones en los portales reales: allí `/api/demo-session` responde 404.
