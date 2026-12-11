# Onza · Dependencias externas y bloqueos

Fecha: 2026-12-11. Cada fila es algo que el código no puede resolver solo.

| # | Dependencia | Bloquea | Quién la resuelve | Estado | Referencia |
|---|---|---|---|---|---|
| 1 | Aplicar migraciones 066–071 en `onza-dev` | Ver la caja en el sitio alojado; publicar `main` | Persona con acceso a `onza-dev` (o una sesión con la API de gestión válida). Esta sesión recibió 401 de la API de gestión | **Pendiente** | `ONZA_DEPLOYMENT_GUIDE.md` |
| 2 | Contrato, manual y certificación BAC | Cobro con tarjeta integrado (F06), reembolsos de pasarela (A15, A16) | Dueño + BAC | Bloqueado | PEN-006, `docs/pagos-bac.md` |
| 3 | Documentación y contrato Omvo Pay / PowerTranz | Alternativas de pasarela | Dueño + proveedor | Bloqueado | `registry.ts` |
| 4 | Proveedor de factura electrónica o certificado de firma de Hacienda | G01, G03, G04: **impide operar como POS principal** | Dueño (contrato) + contador | Bloqueado | `ONZA_POS_READINESS_REPORT.md` |
| 5 | Hardware físico (impresora térmica, lector, gaveta, tableta) | Verificar O01–O04, A18, B10 | Dueño (compra o préstamo) | Sin hardware | `ONZA_HARDWARE_COMPATIBILITY.md` |
| 6 | iPhone y Android físicos | PEN-002, PEN-045 | Persona del equipo | Pendiente | Diario |
| 7 | CI con Docker (Supabase local) | Prueba de concurrencia real con varias conexiones | GitHub Actions (ya existe el job `supabase-integration`) | El contenedor de la sesión no puede (PEN-058) | Diario |
| 8 | Proyecto de producción separado con copias de seguridad | Q02, Q04 | Dueño | Pendiente | PEN-016, PEN-034 |
| 9 | Plan de pago de Cloudflare Workers | Cortes de CPU del ~3 % en el plan gratuito | Dueño | Pendiente | PEN-061 |
| 10 | Proveedores de Connect (delivery, contabilidad) con contrato | Integraciones P02, P05 | Dueño | No iniciado | `ONZA_INTEGRATIONS_DIRECTORY.md` |
| 11 | Datos suficientes para IA | R01: no se generan predicciones sin historia real | Tiempo de operación | No iniciado | — |
| 12 | SMTP propio | Correos de Auth | Dueño | Pendiente | PEN-015 |
