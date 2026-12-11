# Onza · Costos de operación

Fecha: 2026-12-11. Precios públicos de lista consultados el 2026-12-11 en las páginas oficiales (ver fuentes). Pueden cambiar: confirmarlos antes de presupuestar. Montos en USD sin impuestos.

## Infraestructura compartida (multi-tenant: un solo despliegue para todos los locales)

| Servicio | Plan | Precio de lista | Incluye | Nota para Onza |
|---|---|---|---|---|
| Cloudflare Workers | Paid | **US$5/mes** mínimo por cuenta | 10 M solicitudes/mes (+US$0,30 por millón extra); 30 M ms de CPU/mes (+US$0,02 por millón de ms) | Hoy la demo está en el plan gratuito y sufre cortes de CPU del ~3 % (PEN-061). El plan de pago es requisito antes de cualquier piloto |
| Supabase | Pro | **US$25/mes** por organización | US$10/mes de créditos de cómputo (cubre una instancia Micro) | Producción separada de `onza-dev` (Q04): cada proyecto adicional suma su cómputo. Ejemplo oficial: dos proyectos Micro ≈ US$35/mes. PITR y réplicas se cobran aparte |
| Dominio | — | Variable | — | PEN-031 |
| SMTP transaccional | — | Variable según proveedor | — | PEN-015 |

**Piso mensual estimado** (producción + desarrollo en Supabase Pro con dos proyectos Micro, Workers Paid, sin PITR): ≈ **US$40/mes** para toda la plataforma, antes de uso excedente. Es un cálculo con precios de lista, no una factura.

### Uso por local (estimación, no medida)

La caja hace una solicitud por acción (agregar, enviar, cobrar) y la cocina consulta cada 5 s mientras está abierta. Una pantalla de cocina abierta 8 h son ≈ 5 760 solicitudes por noche (≈ 173 000 al mes). Con 20 locales con cocina abierta todas las noches, ≈ 3,5 M de solicitudes al mes solo de cocina: dentro de los 10 M incluidos del plan Workers Paid. El CPU por solicitud de la caja **no se midió** en el Worker alojado (las migraciones no están aplicadas): medirlo con `wrangler tail` antes de comprometer precios.

## Costos que dependen de terceros (sin cotizar)

| Concepto | De qué depende | Estado |
|---|---|---|
| Comisión por transacción con tarjeta | Contrato con BAC, Omvo Pay o PowerTranz | Sin contrato; no se puede estimar sin inventar |
| Factura electrónica | Proveedor de facturación (cobro por documento o mensual) o certificado de firma propio | Sin proveedor elegido |
| Hardware por local | Tableta, impresora térmica, lector, gaveta | Sin cotización; ver `ONZA_HARDWARE_COMPATIBILITY.md` |
| Datáfono | Lo provee y cobra el banco del local | Fuera de Onza |

## Fuentes

- [Cloudflare Workers · Pricing](https://developers.cloudflare.com/workers/platform/pricing/)
- [Supabase · Pricing](https://supabase.com/pricing)
- [Supabase · Manage Compute usage](https://supabase.com/docs/guides/platform/manage-your-usage/compute)
