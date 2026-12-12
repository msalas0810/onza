# Facturación electrónica (núcleo)

Estado: **núcleo de datos y estados listo; NO genera XML, NO firma y NO envía a Hacienda.**

## Qué hace hoy

Migración `202612120073_fiscal_core.sql` (aplicada en `onza-dev`):

- Configuración por local (`fiscal_settings`): modo `off`, `external` u `onza`; emisor, sucursal, terminal, ambiente (pruebas o producción) y contingencia.
- Consecutivos por local y tipo (`fiscal_counters`) y clave numérica de 50 dígitos (`private.fiscal_clave`), sin huecos ni repeticiones (único por local).
- Comprobantes (`fiscal_documents`): tiquete, factura, nota de crédito, nota de débito y «externo». Un solo comprobante activo por cuenta.
- Máquina de estados `pending_signature → signed → submitted → accepted | rejected`, `contingency` y `canceled`. **Solo el proceso de envío futuro** puede llevar un comprobante a firmado, enviado o aceptado: ninguna función pública lo permite.
- Requisitos al emitir: cuenta pagada, CABYS en todas las líneas, receptor válido para factura. Idempotente.
- Notas de crédito/débito solo sobre un comprobante **aceptado**; la suma de créditos nunca supera el total.
- Anular (solo no aceptados) y reintentar (máximo 5) con auditoría. Los datos del receptor no van al registro de auditoría.
- Modo `external`: se registra el número del comprobante del sistema de facturación externo sin duplicar el comprobante.

## Qué falta (bloqueado por terceros)

1. Generación del XML según el esquema vigente de Hacienda.
2. Certificado digital del emisor y firma (XAdES).
3. Envío, consulta de estado y manejo de rechazos contra la API de Hacienda (o un proveedor autorizado).
4. Validar contra la norma vigente: códigos de tipo (01 factura, 02 nota de débito, 03 nota de crédito, 04 tiquete), formato de clave y consecutivo, y condiciones de venta/medios de pago.

Hasta cerrar esos puntos, un comprobante «pendiente de firma» **no es** una factura válida y la interfaz lo dice. No usar en producción como facturador.
