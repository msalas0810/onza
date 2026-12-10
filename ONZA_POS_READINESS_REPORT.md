# Onza · Informe de madurez y preparación

Fecha: 2026-12-10. Base: `ONZA_POS_MASTER_CHECKLIST.csv`. Sin pruebas ejecutadas: los porcentajes miden **cobertura declarada en código** y **estado verificado**, que hoy es cero.

## Cifras de la matriz (133 funcionalidades)

| Estado | Número | % |
|---|---|---|
| Total evaluadas | 133 | 100 |
| OPERATIVA (implementada, conectada y verificada) | **0** | 0,0 |
| IMPLEMENTADA SIN VERIFICAR | 28 | 21,1 |
| PARCIAL | 25 | 18,8 |
| SOLO FRONTEND | 0 | 0,0 |
| SOLO BACKEND | 1 | 0,8 |
| SIMULADA | 3 | 2,3 |
| NO IMPLEMENTADA | 72 | 54,1 |
| BLOQUEADA | 4 | 3,0 |
| NO APLICA | 0 | 0,0 |

De las 55 funcionalidades P0, 28 son NO IMPLEMENTADA o BLOQUEADA. Ninguna P0 está verificada.

## Tres medidas separadas

- **Cobertura funcional** (tiene algún código o modelo): 57 de 133 = **42,9 %**.
- **Funcionamiento verificado** (probado en ambiente, con evidencia): **0 %**.
- **Preparación para producción como POS principal**: **0 %**. Requiere que las 55 P0 estén verificadas, y 28 no existen.

## Madurez por módulo

Metodología: cada funcionalidad vale según su estado (IMPLEMENTADA SIN VERIFICAR = 0,5; PARCIAL = 0,25; SIMULADA o SOLO BACKEND = 0,1; NO IMPLEMENTADA o BLOQUEADA = 0) y se pondera por prioridad (P0 = 3, P1 = 2, P2 y P3 = 1). El valor es la media ponderada. Ninguna cifra de esta tabla cuenta como verificada: el máximo posible sin pruebas es 50 % (todo IMPLEMENTADA SIN VERIFICAR).

| Módulo | Funcionalidades | Cobertura | Madurez ponderada |
|---|---|---|---|
| Caja | 20 | 35 % | 9,6 % |
| Pedidos | 17 | 59 % | 28,6 % |
| Catálogo | 14 | 43 % | 22,1 % |
| Mesas | 10 | 40 % | 15,3 % |
| Bebidas / inventario | 9 | 22 % | 7,5 % |
| Pagos | 16 | 44 % | 11,8 % |
| Facturación CR | 4 | 0 % | 0,0 % |
| Compras | 2 | 0 % | 0,0 % |
| Personal | 7 | 57 % | 27,6 % |
| Reportes | 5 | 60 % | 30,0 % |
| Prevención de pérdidas | 2 | 50 % | 16,7 % |
| CRM y social | 6 | 100 % | 37,1 % |
| Eventos | 3 | 33 % | 12,5 % |
| Offline | 2 | 50 % | 12,5 % |
| Hardware | 4 | 0 % | 0,0 % |
| Integraciones | 5 | 20 % | 11,1 % |
| Arquitectura | 6 | 67 % | 23,2 % |
| Inteligencia | 1 | 0 % | 0,0 % |

**Madurez global ponderada: 16,6 %.** Cobertura global: 42,9 %.

**Nota sobre CRM.** Tiene la cobertura más alta (100 %) y la madurez más alta de los módulos complementarios (37,1 %), pero se excluye del cálculo de preparación. Sus funciones no compensan caja, pagos, facturación, inventario ni continuidad. Por eso el índice de preparación para operar como POS principal solo mira los módulos críticos (Caja, Pagos, Facturación, Bebidas, Personal, Offline).

## Preparación para operar como POS principal

Módulos críticos (Caja 9,6 %, Pagos 11,8 %, Facturación 0 %, Bebidas 7,5 %, Personal 27,6 %, Offline 12,5 %): **promedio simple 11,5 %**, y **0 % verificado**. Un único módulo crítico en 0 % (Facturación) basta para bloquear la venta como POS principal, por la regla de no compensar.

## Dictamen

- Como POS principal de un bar: **no**.
- Como plataforma de pedidos complementaria con pago simulado: **parcialmente**, sin verificación en producción.
- Comercializable hoy: solo como demo, con las advertencias de PEN-016 y PEN-025.

## Lo que se debe corregir antes de cualquier venta

1. Resolver H9: confirmar qué proyecto respondió la consulta y si los datos de demo existen.
2. Recuperar y versionar las 4 migraciones presentes en la base y ausentes del repo (H10).
3. Crear producción separada con backups (Q02, Q04).
4. Ejecutar `supabase/tests/rls.test.sql` y la prueba de concurrencia de `scripts/audit/concurrency.mjs`, y registrar el resultado.
5. Confirmar que `allow_scenarios` está en `false` en producción.
6. Confirmar la rotación de credenciales expuestas (PEN-025, PEN-051).
