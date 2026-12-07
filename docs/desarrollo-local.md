# Desarrollo local

Un solo punto de partida para correr Onza en tu máquina. Se desarrolla en la rama **`dev`**. `main` es la demo estable publicada (ver [`operacion/publicar-main.md`](operacion/publicar-main.md)). Las dos ramas corren igual.

Requisitos: Node 24 (`.nvmrc`), Git y `npm ci`. Docker solo para el camino B.

```sh
git clone https://github.com/msalas0810/onza.git && cd onza
git switch dev
nvm use
npm ci
```

## A · Simulador (recomendado, sin Docker ni cuentas)

```sh
npm run demo:local
```

- La app queda en http://127.0.0.1:3100 con un servidor de verificación en `:54321`. Corre las migraciones reales sobre PGlite y arranca con datos limpios cada vez.
- Entrar:

  | Rol | Dónde |
  | --- | --- |
  | Cualquiera, con un clic | `/interno`, código `onza-demo-local-2026` |
  | Cliente | `/acceso` → «Entrar» con `maria@correo.demo` o `@mariasolis`, más cualquier contraseña de 8 o más caracteres |
  | Mesa 7 de Picnic | `/v/picnic?spot=50000000-0000-4000-8000-000000000007` |

- Opciones (se pueden combinar):

  | Opción | Qué hace |
  | --- | --- |
  | `-- --prod` | Compilada: más rápida y sin avisos de desarrollo. Es la que conviene para pruebas de navegador. |
  | `-- --scenarios` | Permite simular rechazos y cobros sin respuesta. |
  | `-- --social` | Enciende Amigos, Actividad y Juego, que solo viven en `dev`. |
  | `-- --lan` | Teléfono y computadora en la misma red de confianza. Sin https no hay cámara: el retiro se valida con el código. |

- Simulación de una noche:
  1. En una terminal: `npm run demo:local -- --scenarios --prod`.
  2. En otra: `npm run test:shift:local`.
  3. La prueba recorre el alta en tres pasos (abandonar y retomar), el ingreso con @usuario, dos locales, la barra, el retiro con QR o código, el dueño y el aislamiento. Deja la evidencia en `test-results/evidence/busy-shift.json`.
- Límites del simulador: **no es Supabase**.
  - Acepta cualquier contraseña.
  - No manda correos.
  - No tiene sesiones anónimas, así que **el pedido como invitado no se puede probar acá**.
  - El canal en vivo solo avisa que hubo cambios.
  - Para invitado y correo, usá el camino B.
- Puertos ocupados: `PORT=3200 SHIM_PORT=54322 npm run demo:local`. Next permite un solo `next dev` por carpeta.
- Si agregás una migración, sumala a las listas de `scripts/local-shim/index.mjs`, `tests/db/helpers.ts` y `scripts/db/generate-db-types.mjs`. `tests/scripts/migration-lists.test.ts` avisa si falta la última.

## B · Supabase local con Docker (Auth real, invitado y correo)

```sh
npm run db:start            # Supabase en Docker: API :54321, base :54322, Studio :54323, Mailpit :54324
npm run demo:configure      # crea .env.local con las claves de esta instancia (no pisa uno existente)
npm run demo:seed-users     # cuentas demo
npm run dev                 # http://127.0.0.1:3000
```

- **Correo:** todo lo que Auth envía (recuperación de contraseña, confirmación, enlaces) llega a **Mailpit**, en http://127.0.0.1:54324. No sale nada a Internet.
- **Alta con confirmación:** el `supabase/config.toml` comprometido abre sesión al crear la cuenta (sin confirmación), igual que CI. Para probar el correo de confirmación:
  1. En tu copia, agregá `enable_confirmations = true` en `[auth.email]`.
  2. Reiniciá con `npx supabase stop && npm run db:start`.
  3. Creá una cuenta en `/acceso?next=/v/picnic` → «Crear cuenta».
  4. Abrí el enlace en Mailpit, completá los tres pasos y verificá que volvés a `/v/picnic`.
  5. **No comprometas** ese cambio.
- **Invitado:** `GUEST_ORDERS=true` en `.env.local` muestra «Continuar como invitado» en `/acceso`. Al crear la cuenta o entrar, sus pedidos pasan a la cuenta.
- Apagar: `npx supabase stop`.

## Antes de un PR

```sh
npm run check                         # tipos, lint, pruebas (PGlite con RLS) y build
node scripts/audit/scan-secrets.mjs   # sin secretos ni NEXT_PUBLIC_* peligrosos
```

`.env.local` tiene secretos de servidor: está ignorado y no se comparte. Qué variable va dónde: comentarios de [`.env.example`](../.env.example).
