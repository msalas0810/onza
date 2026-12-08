/**
 * Formato de números, dinero y fechas para toda la app: un solo lugar y formateadores `Intl` creados una vez.
 *
 * - Construir un `Intl.NumberFormat`/`DateTimeFormat` es caro; antes se creaba uno por render (y uno por fila en la
 *   cola del local). Acá se crean al cargar el módulo y se reutilizan.
 * - Las fechas van siempre en hora de Costa Rica. Con `toLocaleString()` sin zona, una página del servidor
 *   (Cloudflare Workers corre en UTC) mostraba la hora seis horas adelantada y no coincidía con la del navegador.
 * - Los montos llegan en unidades menores (céntimos), como los guarda la base.
 */
export const LOCALE = "es-CR";
export const TIME_ZONE = "America/Costa_Rica";

const crc = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: "CRC",
  maximumFractionDigits: 0,
});
const integer = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 });
const day = new Intl.DateTimeFormat(LOCALE, { timeZone: TIME_ZONE, dateStyle: "short" });
const dayShort = new Intl.DateTimeFormat(LOCALE, { timeZone: TIME_ZONE, day: "numeric", month: "short" });
const dateTime = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  dateStyle: "short",
  timeStyle: "short",
});
const dateTimeSeconds = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  dateStyle: "short",
  timeStyle: "medium",
});

type DateInput = string | number | Date;

/** «₡4 500»: un monto en unidades menores, redondeado a colones. */
export const formatCrc = (minor: number) => crc.format(Math.round(minor / 100));
/** «4 500»: un entero con separador de miles. */
export const formatNumber = (value: number) => integer.format(value);
/** «12,5 %» desde puntos básicos (1250). Vacío: «—». */
export const formatPercentBps = (bps: number | null | undefined) =>
  bps == null ? "—" : `${decimal.format(bps / 100)} %`;
/** «8/12/26»: solo el día. */
export const formatDay = (value: DateInput) => day.format(new Date(value));
/** «8 dic»: día y mes cortos. */
export const formatDayShort = (value: DateInput) => dayShort.format(new Date(value));
/** «8/12/26, 9:15 p. m.». Vacío: «—». */
export const formatDate = (value: DateInput | null | undefined) =>
  value == null || value === "" ? "—" : dateTime.format(new Date(value));
/** «8/12/26, 9:15:09 p. m.»: para registros donde importa el segundo (auditoría, movimientos). */
export const formatDateTimeSeconds = (value: DateInput) => dateTimeSeconds.format(new Date(value));
/** «9:15 p.m.»: la hora con el estilo de reloj de toda la app (ver `clock.ts`). */
export { formatClock } from "./clock";
