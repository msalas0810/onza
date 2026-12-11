# Onza · Compatibilidad de hardware

Fecha: 2026-12-11. Tres niveles, como pide la regla de producto:

- **Teórica**: debería funcionar por cómo está construido, sin prueba.
- **Simulada**: probada con un sustituto (navegador de escritorio, Playwright, teclado).
- **Verificada**: probada con el dispositivo físico, con evidencia. **Ningún dispositivo está verificado hoy.**

Cada terminal registrada en `public.pos_terminals` guarda su `kind` y su `verification` (`theoretical`, `simulated`, `verified`), para que el panel no prometa más de lo probado.

| Dispositivo | Cómo lo usa Onza | Nivel | Evidencia / nota |
|---|---|---|---|
| Computadora o tableta con navegador moderno (caja) | Página web `/staff/[venueId]/caja` | **Simulada** | Chrome de escritorio 1280 px y 390 px, claro y oscuro (`docs/operacion/evidencia-pos/`), E2E `tests/e2e/pos.spec.ts` |
| iPad / tableta Android | La misma página | Teórica | Controles ≥ 44 px; no se probó en tableta física (PEN-002) |
| iPhone / Android (mesero) | La misma página en 390 px | Simulada | Captura 390 px; sin teléfono físico |
| Pantalla de cocina (TV o tableta) | `/staff/[venueId]/kds`, sondeo cada 5 s | Simulada | Capturas claro/oscuro |
| Impresora de recibos | Diálogo de impresión del sistema (`window.print`, CSS de impresión) | Teórica | Sin ESC/POS. AirPrint o controlador del sistema operativo deberían imprimir; no probado |
| Impresora de comandas | — | No soportada | B10 no implementada |
| Lector de código de barras USB/Bluetooth (modo teclado) | Escribe el código y Enter en el buscador de la caja | Simulada (teclado) | Sin lector físico |
| Gaveta de dinero | — | No soportada | Normalmente se abre por la impresora (pulso ESC/POS): no implementado |
| Datáfono | Externo: se registra el cobro con código de autorización | Registro operativo; integración bloqueada | Integración requiere SDK y contrato del adquirente |
| Balanzas y sensores de botella | — | No soportados | E09 no implementada |
| Cámara para escanear QR | Flujo de retiro existente | Teórica para POS | PEN-002 |

## Para pasar un dispositivo a «verificada»

1. Probarlo físicamente con la versión publicada.
2. Guardar evidencia (foto o video, modelo, sistema operativo, navegador) en `docs/operacion/` y una entrada en `DIARIO.md`.
3. Cambiar la terminal a `verification: "verified"` desde el panel de caja.
