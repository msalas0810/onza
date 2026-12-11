# Onza · Informe de madurez y preparación (actualizado)

Fecha: 2026-12-11. Base: `ONZA_POS_MASTER_CHECKLIST.csv` (133 funcionalidades originales + 10 adicionales X01–X10).
Rama: `claude/compassionate-feynman-rp7d7p`. La versión anterior (2026-12-10, commit `e409801`) daba 0 % verificado y 16,6 % de madurez.

## Qué significa cada estado

| Estado | Criterio | Peso en la madurez |
|---|---|---|
| OPERATIVA EN LOCAL | Pruebas automatizadas en verde **y** recorrido en navegador contra el simulador local (`npm run demo:local`) | 0,8 |
| IMPLEMENTADA CON PRUEBAS | Pruebas automatizadas de base de datos o unitarias en verde, sin recorrido manual completo en navegador | 0,65 |
| IMPLEMENTADA SIN VERIFICAR | Código presente (según la auditoría), sin prueba nueva en esta implementación | 0,5 |
| PARCIAL | Cubre una parte de la funcionalidad | 0,25 |
| SIMULADA / SOLO BACKEND | Simulación o backend sin interfaz | 0,1 |
| NO IMPLEMENTADA / BLOQUEADA | No existe, o depende de un tercero | 0 |

Ninguna funcionalidad nueva está **verificada en producción** ni en `onza-dev`: las migraciones 066–071 no están aplicadas en ningún entorno alojado (ver "Bloqueos"). El peso máximo (1,0, OPERATIVA en producción) no lo alcanza nada todavía.

## Cifras (133 originales)

| Estado | Antes (12-10) | Ahora (12-11) | % ahora |
|---|---|---|---|
| OPERATIVA EN LOCAL | 0 | **14** | 10,5 |
| IMPLEMENTADA CON PRUEBAS | 0 | **33** | 24,8 |
| IMPLEMENTADA SIN VERIFICAR | 28 | 23 | 17,3 |
| PARCIAL | 25 | 25 | 18,8 |
| SIMULADA | 3 | 3 | 2,3 |
| SOLO BACKEND | 1 | 1 | 0,8 |
| NO IMPLEMENTADA | 72 | **30** | 22,6 |
| BLOQUEADA | 4 | 4 | 3,0 |

- **Cobertura funcional** (algún código o modelo): 99 de 133 = **74,4 %** (antes 42,9 %).
- **Con pruebas automatizadas nuevas**: 47 de 133 = **35,3 %** (antes 0 %).
- **Verificado en producción**: **0 %**.
- **P0 (55)**: 10 operativas en local, 13 con pruebas, 11 sin verificar, 10 parciales, 5 no implementadas, 3 bloqueadas, 2 simuladas, 1 solo backend.

Las 10 adicionales: 8 implementadas con pruebas, 1 operativa en local (navegación del panel), 1 bloqueada (registro de pasarelas).

## Madurez por módulo (misma metodología ponderada por prioridad: P0 = 3, P1 = 2, P2/P3 = 1)

| Módulo | Funcionalidades | Cobertura | Madurez antes | Madurez ahora |
|---|---|---|---|---|
| Caja | 20 | 100 % | 9,6 % | **64,9 %** |
| Pedidos | 17 | 94 % | 28,6 % | 49,5 % |
| Catálogo | 14 | 57 % | 22,1 % | 34,6 % |
| Mesas | 10 | 70 % | 15,3 % | 36,9 % |
| Bebidas / inventario | 9 | 78 % | 7,5 % | 47,0 % |
| Pagos | 16 | 69 % | 11,8 % | 39,5 % |
| Facturación CR | 4 | 25 % | 0,0 % | 6,2 % |
| Compras | 2 | 50 % | 0,0 % | 32,5 % |
| Personal | 7 | 100 % | 27,6 % | 51,6 % |
| Reportes | 5 | 100 % | 30,0 % | 50,0 % |
| Prevención de pérdidas | 2 | 100 % | 16,7 % | 51,7 % |
| CRM y social | 6 | 100 % | 37,1 % | 37,1 % |
| Eventos | 3 | 33 % | 12,5 % | 12,5 % |
| Offline | 2 | 50 % | 12,5 % | 12,5 % |
| Hardware | 4 | 25 % | 0,0 % | 7,1 % |
| Integraciones | 5 | 20 % | 11,1 % | 11,1 % |
| Arquitectura | 6 | 67 % | 23,2 % | 31,4 % |
| Inteligencia | 1 | 0 % | 0,0 % | 0,0 % |

**Madurez global ponderada: 41,9 %** (antes 16,6 %).

## Preparación para operar como POS principal

Módulos críticos: Caja 64,9 %, Pagos 39,5 %, Facturación 6,2 %, Bebidas 47,0 %, Personal 51,6 %, Offline 12,5 %. **Promedio simple: 37,0 %** (antes 11,5 %). **Verificado en producción: 0 %.**

Por la regla de no compensar, dos módulos críticos siguen bloqueando la venta como POS principal en Costa Rica:

1. **Facturación electrónica (G01, G03, G04)**: un bar que vende al público debe emitir tiquetes o facturas electrónicas de Hacienda. No existe emisión: falta proveedor/certificado (ver `ONZA_EXTERNAL_DEPENDENCIES.md`). Hoy el recibo de caja dice explícitamente que no es comprobante fiscal.
2. **Operación sin internet (N01)**: la caja exige conexión. Una caída de red detiene la venta.

## Dictamen

- **Como POS principal de un bar en Costa Rica: todavía no.** Faltan facturación electrónica y modo sin conexión, y nada está aplicado en un entorno alojado.
- **Como caja complementaria** (cobro presencial registrado: efectivo, datáfono externo del banco, SINPE con referencia, con turnos, arqueo, mesas, cocina, recetas y auditoría) junto a un sistema fiscal existente: **lista para piloto controlado** después de aplicar 066–071 en `onza-dev`, repetir el E2E contra el entorno alojado y probar en tableta física.
- **Cobro integrado con tarjeta**: bloqueado (BAC, Omvo Pay, PowerTranz sin contrato ni documentación oficial en el repo).

## Antes de cualquier piloto

1. Aplicar 066–071 en `onza-dev` (orden numérico, ver `ONZA_DEPLOYMENT_GUIDE.md`) y correr `get_advisors` de seguridad.
2. Ejecutar `tests/e2e/pos.spec.ts` contra la preview alojada.
3. Probar la caja en una tableta y un teléfono físicos (PEN-002), con impresora del sistema si se van a imprimir recibos.
4. Correr la prueba de concurrencia real en CI con Docker (PEN-058): PGlite usa una sola conexión.
5. Proyecto de producción separado con copias de seguridad (Q02, Q04).
