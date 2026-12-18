import styles from "./platform.module.css";

const TIME_ZONE = "America/Costa_Rica";

/** Fecha de hoy en Costa Rica como AAAA-MM-DD, la misma base que usa el resumen para contar los días. */
function todayInCostaRica(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Los últimos `days` días, del más viejo a hoy, para que un día sin pedidos se vea como un cero y no desaparezca. */
export function periodDays(days: number, end?: string, now = new Date()): string[] {
  const [y, m, d] = (end?.slice(0, 10) ?? todayInCostaRica(now)).split("-").map(Number);
  return Array.from({ length: days }, (_, i) => {
    const day = new Date(Date.UTC(y, m - 1, d - (days - 1 - i)));
    return day.toISOString().slice(0, 10);
  });
}

const dayLabel = (iso: string) =>
  new Intl.DateTimeFormat("es-CR", { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(`${iso}T00:00:00Z`));

/** Barras por día con cero visible, la cifra encima y la fecha debajo. */
export function DayBars({ data, days, end }: { data: { day: string; orders: number }[]; days: number; /** Último día (AAAA-MM-DD); por defecto, hoy en Costa Rica. */ end?: string }) {
  const counts = new Map(data.map((d) => [d.day.slice(0, 10), d.orders]));
  const series = periodDays(days, end).map((day) => ({ day, orders: counts.get(day) ?? 0 }));
  const max = Math.max(1, ...series.map((d) => d.orders));
  const total = series.reduce((sum, d) => sum + d.orders, 0);
  // Con 30 días no caben todas las fechas: se rotula hoy y una de cada cinco hacia atrás.
  const every = days > 14 ? 5 : 1;
  return (
    <figure className={styles.dayBars}>
      <ol aria-label={`Pedidos por día: ${total} en ${days === 1 ? "el día" : `${days} días`}`}>
        {series.map((d, i) => {
          const labelled = (series.length - 1 - i) % every === 0;
          return (
            <li key={d.day} data-zero={d.orders === 0 ? "true" : undefined}>
              <span className={styles.dayCount}>{d.orders > 0 ? d.orders : ""}</span>
              <span className={styles.dayBar} style={{ height: `${d.orders === 0 ? 0 : Math.max(4, (d.orders / max) * 100)}%` }} />
              <span className={styles.dayLabel} aria-hidden={labelled ? undefined : "true"}>
                {labelled ? dayLabel(d.day) : ""}
              </span>
              <span className="sr-only">{`${dayLabel(d.day)}: ${d.orders} pedidos`}</span>
            </li>
          );
        })}
      </ol>
    </figure>
  );
}
