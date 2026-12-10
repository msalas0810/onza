# Onza · Análisis de brechas

Base: `ONZA_POS_MASTER_CHECKLIST.csv` (133 funcionalidades). Prioridades: **P0** bloquea la operación comercial · **P1** indispensable para un POS competitivo · **P2** diferenciación · **P3** complementaria.

## P0 · bloquea la operación comercial (28 sin construir o bloqueadas, de 55 P0)

| Brecha | IDs | Dependencias | Riesgo |
|---|---|---|---|
| Venta presencial en caja (pantalla táctil) | A01, B03 | Modelo de turno (A03) | Alto |
| Turno, apertura, fondo inicial, arqueo y movimientos de efectivo | A03, A06 | Ninguna | Alto |
| Cuenta abierta (tab) por mesa y cliente | A07 | Cambio de modelo de cobro (hoy todo se prepaga) | Alto |
| Pagos parciales y mixtos | A10, F08 | A07, pasarela real | Alto |
| Efectivo, tarjeta y SINPE como métodos de pago | F01, F02, F03 | Pasarela BAC (BLOQUEADA, PEN-006) | Alto |
| Integración BAC y estados del procesador | F06, F16 | Manual y acuerdo BAC | Alto (bloqueada externamente) |
| Impuestos y cargos (IVA, servicio) | C06 | Reglas tributarias | Alto |
| Facturación electrónica (Hacienda, CABYS, notas de crédito) | G01–G04 | Proveedor fiscal o integración directa; contingencia | Alto (BLOQUEADA) |
| Modificadores e instrucciones | B06 | Modelo de `order_items` | Alto |
| Recetas, ingredientes y descuento de insumos | E04, E05 | Unidades de medida (E02) | Alto |
| Inventario físico vs teórico, mermas | E06 | E04 | Alto |
| Descuentos y cortesías autorizadas | A12 | Permisos granulares (I02 PARCIAL) | Alto |
| Anulación y reembolso reales | A13 (parcial), A15, A16 | Pasarela real | Alto |
| Operación offline (cola de pedidos y pagos en efectivo) | N01 | Diseño de sincronización | Alto |
| Recuperación de transacción interrumpida probada | N02 | Pruebas con corte de red | Alto |
| Datáfono integrado | O04 | Pasarela | Alto |
| Backups con PITR y ambiente de producción separado | Q02, Q04 | Plan de Supabase | Alto |
| Aislamiento entre comercios probado | I07 (IMPLEMENTADA SIN VERIFICAR) | Ejecutar `supabase/tests/rls.test.sql` ampliado | Alto |
| Cobro con verificación de quién cobra (PIN o sesión de caja) | I03 | I02 | Medio |
| Control de conciliación contra extracto bancario | F12 | Datos bancarios | Alto |
| Estado de cierre de caja con arqueo real | A04 (PARCIAL) | A03 | Alto |

## P1 · indispensable para un POS competitivo (48 funcionalidades)

Múltiples cajas (A05), división y transferencia de cuentas (A08, A09, D04), propinas (A11), devoluciones (A14), recibos y comandas impresos (A17, A18, B10, O01), KDS y estaciones (B08, B09), cancelación parcial (B15), SKU y código de barras (C03), precios por sucursal confirmados (C04), precios por horario (C05), ocupación de mesas y asignación de meseros (D03), múltiples barras (D05), registro de turnos y asistencia (I04), ventas por empleado (I05), costos y márgenes (E08, J03), contracargos (F14), API pública e integraciones (P01–P05), mayoría de edad verificada (M03), alertas de stock (E07, ya PARCIAL).

## P2 · diferenciación comercial (25)

Happy hours, combos y descuentos por cantidad (C07–C09), reservaciones y lista de espera de mesa (D07, D08), zonas VIP y productos VIP (C13, D06), eventos, aforo y QR de acceso (M01, M02), priorización de pedidos (B12), gift cards (F10), cupones y membresías (L02, L03), flujo de caja (J05), alertas de anomalías (K02), balanzas (E09, O02, O03).

## P3 · complementarias (5)

Juego social y ranking (L05 ya funciona, IMPLEMENTADA SIN VERIFICAR), servidor MCP (P04), inteligencia y predicción (R01), productos VIP y cerveza de barril (E03).

## Dependencias y orden lógico

1. **Modelo de caja y turno** (A03, A06, I03): base de todo lo que cobra en el local.
2. **Cuenta abierta y pagos mixtos** (A07, A08, A10): depende del modelo de caja.
3. **Métodos de pago y proveedor**: efectivo y registro manual pueden hacerse antes de BAC; la tarjeta y SINPE dependen de BAC o de otro proveedor.
4. **Impuestos y facturación** (C06, G01–G04): depende de la decisión de proveedor fiscal.
5. **Modificadores, estaciones y KDS** (B06, B08, B09): construirlos antes que las recetas.
6. **Recetas e inventario de bebidas** (E02, E04–E06): depende de unidades de medida.
7. **Offline** (N01, N02): es la tarea de arquitectura más grande; conviene decidirla temprano porque afecta a 1–6.
8. **Integraciones y API** (P01–P05): al final, con claves de integrador y webhooks.

## Riesgos transversales

- Entregar cobro sin verificar aislamiento entre comercios (I07) es el riesgo de seguridad más alto.
- Activar `allow_scenarios` en producción permitiría simular cobros. Debe quedar apagado en producción y verificarse con una consulta.
- El stock en `onza-dev` está vacío (0 filas). Cualquier prueba de agotado o de sobreventa exige cargar stock antes.
