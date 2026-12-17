# Noche llena: antes y después (D-2026-12-16-01)

Pantallas comparables (mismo simulador, mismos datos de capturas, tema oscuro, iPhone 390 / iPad / escritorio) de los recorridos que cambiaron, y los estados de la noche que solo aparecen en movimiento.

- `index.html`: galería antes/después (abrir en el navegador). Generada con `scripts/design/gallery.py` desde `scripts/design/capture.mjs`.
- `estados/`: capturas de `scripts/design/rush.mjs` (dos barras + cliente, 16 comandas) y `scripts/design/extras.mjs` (acceso desde QR, cercanía, cierre y agotados del dueño, selector de barras).
- `rush.json` y `extras.json`: qué se comprobó, toques por recorrido, respuestas del servidor durante la carrera de dos operadores y qué fue simulado en el navegador.

Reproducir (solo simulador local):

```bash
npm run demo:local -- --prod --scenarios
```

```bash
node scripts/design/rush.mjs --out test-results/rush
```

```bash
node scripts/design/extras.mjs --out test-results/extras
```

Simulado en local, no probado contra Supabase real: la red lenta (demora inyectada en `/api/commands`), el corte de red (`context.setOffline`), la ubicación del teléfono (Playwright) y las coordenadas de los locales (SQL de prueba en el simulador; los datos demo no traen coordenadas).
