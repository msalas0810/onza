/**
 * Medidor «Vaso»: un vaso trapezoidal que se llena con el tiempo (o el avance) de algo. El color nunca va solo:
 * `label` es el texto para lector de pantalla y la cifra vive al lado, en quien lo usa.
 * Solo se ve con html[data-skin="vaso"]; con Comanda queda oculto y la banda lateral sigue mandando.
 */
export type GlassTone = "calm" | "warm" | "late" | "ok" | "clear";

export function LevelGlass({
  level,
  tone = "calm",
  label,
  target = true,
  className = "",
}: {
  level: number;
  tone?: GlassTone;
  label: string;
  /** Línea punteada del objetivo al 70 %. */
  target?: boolean;
  className?: string;
}) {
  const value = Math.max(0, Math.min(100, Math.round(level)));
  return (
    <div
      className={`level-glass ${className}`.trim()}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      aria-valuetext={label}
      aria-label={label}
      data-tone={tone}
    >
      <span className="glass" style={{ "--lvl": value } as React.CSSProperties}>
        <i />
      </span>
      {target && <span className="target" aria-hidden="true" />}
    </div>
  );
}
