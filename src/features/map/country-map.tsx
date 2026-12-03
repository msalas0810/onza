"use client";
import { useState } from "react";
import { CR_PROVINCES } from "./costa-rica";
import { cluster, COUNTRY, frame, insideCostaRica, labelPlaces, METRO, scaleBar, toMap, type LatLon } from "./projection";

export type Marker = LatLon & { id: string; name: string; level: 0 | 1 | 2 | 3 };

/** Cabeceras de provincia como referencia: el mapa no tiene calles. */
const PLACES = [
  { name: "San José", latitude: 9.933, longitude: -84.08 },
  { name: "Alajuela", latitude: 10.016, longitude: -84.214 },
  { name: "Heredia", latitude: 9.998, longitude: -84.117 },
  { name: "Cartago", latitude: 9.864, longitude: -83.919 },
  { name: "Liberia", latitude: 10.634, longitude: -85.437 },
  { name: "Puntarenas", latitude: 9.976, longitude: -84.838 },
  { name: "Limón", latitude: 9.991, longitude: -83.036 },
];

const halo = { 0: 0, 1: 17, 2: 23, 3: 30 } as const;

/**
 * Mapa de Costa Rica con los locales que tienen ubicación cargada. Sin proveedor de mapas ni claves: contorno por provincia
 * (Natural Earth, dominio público). La posición de la persona, si la activa, se dibuja aquí y no sale del teléfono.
 */
export function CountryMap({
  markers,
  selected,
  onSelect,
  me,
}: {
  markers: readonly Marker[];
  selected: string | null;
  onSelect: (id: string) => void;
  me: LatLon | null;
}) {
  const placed = markers.filter(insideCostaRica);
  const [box, setBox] = useState(() => (placed.length && placed.every((m) => inBox(m, METRO)) ? METRO : COUNTRY));
  // Unidades del mapa por píxel de pantalla, suponiendo ~360 px de ancho: los puntos se ven igual a cualquier zoom.
  const px = Math.max(box.width, box.height) / 360;
  const groups = cluster(placed, 30 * px);
  const here = me && insideCostaRica(me) ? toMap(me) : null;
  const scale = scaleBar(box.width);

  return (
    <div className="crmap">
      <div className="crmap-views" role="group" aria-label="Acercamiento del mapa">
        <button type="button" aria-pressed={box === COUNTRY} onClick={() => setBox(COUNTRY)}>
          Todo el país
        </button>
        <button type="button" aria-pressed={box === METRO} onClick={() => setBox(METRO)}>
          San José
        </button>
      </div>
      <svg viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`} role="group" aria-label="Mapa de Costa Rica">
        <g aria-hidden="true">
          {CR_PROVINCES.map((p) => (
            <path key={p.name} d={p.d} className="crmap-province" vectorEffect="non-scaling-stroke" />
          ))}
          {labelPlaces(PLACES, groups, px).map((p) => (
            <text key={p.name} x={p.x} y={p.y} fontSize={11 * px} className="crmap-place" textAnchor="middle">
              {p.name}
            </text>
          ))}
        </g>
        {here && (
          <g className="crmap-me" role="img" aria-label="Tu ubicación aproximada">
            <circle cx={here.x} cy={here.y} r={11 * px} className="crmap-me-ring" />
            <circle cx={here.x} cy={here.y} r={5 * px} className="crmap-me-dot" vectorEffect="non-scaling-stroke" />
          </g>
        )}
        {groups.map((g) => {
          const first = g.items[0]!;
          const alone = g.items.length === 1;
          const level = Math.max(...g.items.map((i) => i.level)) as Marker["level"];
          const active = g.items.some((i) => i.id === selected);
          const open = () => (alone ? onSelect(first.id) : setBox(frame(g.items)));
          return (
            <g
              key={first.id}
              className="crmap-marker"
              data-level={level}
              data-selected={active}
              role="button"
              tabIndex={0}
              aria-label={alone ? first.name : `${g.items.length} locales juntos. Acercar`}
              aria-pressed={alone ? active : undefined}
              onClick={open}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                open();
              }}
            >
              <circle cx={g.x} cy={g.y} r={22 * px} className="crmap-hit" />
              {level > 0 && <circle cx={g.x} cy={g.y} r={halo[level] * px} className="crmap-halo" />}
              <circle cx={g.x} cy={g.y} r={(alone ? 7 : 11) * px} className="crmap-dot" vectorEffect="non-scaling-stroke" />
              {!alone && (
                <text x={g.x} y={g.y} fontSize={12 * px} className="crmap-count" textAnchor="middle" dominantBaseline="central">
                  {g.items.length}
                </text>
              )}
              {alone && (active || groups.length <= 4) && (
                <text x={g.x} y={g.y - 13 * px} fontSize={12 * px} className="crmap-name" textAnchor="middle">
                  {first.name.length > 24 ? `${first.name.slice(0, 23)}…` : first.name}
                </text>
              )}
            </g>
          );
        })}
        {box.width < METRO.width && (
          <g className="crmap-scale" aria-hidden="true">
            <path
              d={`M${box.x + 16 * px} ${box.y + box.height - 16 * px}h${scale.units}`}
              vectorEffect="non-scaling-stroke"
            />
            <text x={box.x + 16 * px} y={box.y + box.height - 22 * px} fontSize={11 * px}>
              {scale.label}
            </text>
          </g>
        )}
      </svg>
      <p className="crmap-credit">Contorno: Natural Earth (dominio público). Sin calles.</p>
    </div>
  );
}

function inBox(point: LatLon, box: { x: number; y: number; width: number; height: number }) {
  const at = toMap(point);
  return at.x >= box.x && at.x <= box.x + box.width && at.y >= box.y && at.y <= box.y + box.height;
}
