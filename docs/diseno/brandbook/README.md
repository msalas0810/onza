# Brandbook visual de Onza (ronda «Vaso»)

**Para revisar:** abrí `onza-brandbook.html` en cualquier navegador. Es un único archivo, sin servidor ni red (fuente Inter, logos y capturas van dentro). Pestañas: Resumen · Referencias · Tres direcciones · Brandbook de Vaso · Catálogo interactivo · Crítica · Migración.

Pantallas sueltas para capturar: `onza-brandbook.html#/screen/<imprenta|consola|vaso>/<menu|ticket|barra>?theme=dark|light`.

## Reconstruir

```bash
python3 docs/diseno/brandbook/build.py   # src/ + *.md + capturas/ → onza-brandbook.html
```

Capturas (requiere Playwright): `node docs/diseno/brandbook/capture.mjs <carpeta>`; hojas comparativas: `sheets.py`.

## Alcance

Es una exploración y una **propuesta**: no toca la app (`src/` de Next.js). La migración (`migracion.md`) espera la elección de Manu.
