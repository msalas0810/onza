import { CR_BOUNDS, CR_VIEW } from "./costa-rica";

export type LatLon = { latitude: number; longitude: number };
export type Box = { x: number; y: number; width: number; height: number };

const midLatitude = (((CR_BOUNDS.south + CR_BOUNDS.north) / 2) * Math.PI) / 180;
const xScale = Math.cos(midLatitude);
const unitsPerDegree = CR_VIEW.width / ((CR_BOUNDS.east - CR_BOUNDS.west) * xScale);

/** Equirrectangular, la misma con la que se generó el contorno: suficiente para un país de este tamaño. */
export function toMap({ latitude, longitude }: LatLon) {
  return {
    x: (longitude - CR_BOUNDS.west) * xScale * unitsPerDegree,
    y: (CR_BOUNDS.north - latitude) * unitsPerDegree,
  };
}

/** Dentro del encuadre del mapa (país continental). Fuera de él no se dibuja nada: mejor que un punto mal puesto. */
export const insideCostaRica = ({ latitude, longitude }: LatLon) =>
  latitude >= CR_BOUNDS.south && latitude <= CR_BOUNDS.north && longitude >= CR_BOUNDS.west && longitude <= CR_BOUNDS.east;

export const COUNTRY: Box = { x: 0, y: 0, width: CR_VIEW.width, height: CR_VIEW.height };

const square = (center: { x: number; y: number }, side: number): Box => ({
  x: center.x - side / 2,
  y: center.y - side / 2,
  width: side,
  height: side,
});

export const unitsPerKm = unitsPerDegree / 111.2;

/** San José y alrededores (Gran Área Metropolitana), donde está la mayoría de los locales. */
export const METRO: Box = square(toMap({ latitude: 9.94, longitude: -84.09 }), 34 * unitsPerKm);

/**
 * Encuadre para ver los puntos dados con margen. Nunca acerca más de 1,2 km de lado: el mapa no tiene calles y más cerca
 * dejaría de dar referencia. Sin puntos devuelve el país.
 */
export function frame(points: readonly LatLon[]): Box {
  const inside = points.filter(insideCostaRica).map(toMap);
  if (!inside.length) return COUNTRY;
  const xs = inside.map((p) => p.x);
  const ys = inside.map((p) => p.y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const side = Math.max(1.2 * unitsPerKm, (maxX - minX) * 1.6, (maxY - minY) * 1.6);
  return side >= COUNTRY.width ? COUNTRY : square({ x: (minX + maxX) / 2, y: (minY + maxY) / 2 }, side);
}

/** Agrupa los puntos que a esta escala quedarían unos encima de otros (más cerca que `distance`, en unidades del mapa). */
export function cluster<T extends LatLon>(points: readonly T[], distance: number) {
  const groups: { x: number; y: number; items: T[] }[] = [];
  for (const item of points.filter(insideCostaRica)) {
    const at = toMap(item);
    const near = groups.find((g) => Math.hypot(g.x - at.x, g.y - at.y) < distance);
    if (near) near.items.push(item);
    else groups.push({ ...at, items: [item] });
  }
  return groups;
}

/**
 * Nombres de referencia que caben sin pisarse entre sí ni tapar un local. `px` son las unidades del mapa por píxel de
 * pantalla; el orden de la lista es la prioridad.
 */
export function labelPlaces<T extends LatLon>(places: readonly T[], occupied: readonly { x: number; y: number }[], px: number) {
  const taken = occupied.map((o) => ({ x: o.x, y: o.y }));
  const shown: (T & { x: number; y: number })[] = [];
  for (const place of places) {
    const at = toMap(place);
    if (taken.some((t) => Math.abs(t.x - at.x) < 60 * px && Math.abs(t.y - at.y) < 20 * px)) continue;
    taken.push(at);
    shown.push({ ...place, ...at });
  }
  return shown;
}

/** Barra de escala para las vistas cercanas: la distancia redonda más grande que ocupa como mucho un tercio del ancho. */
export function scaleBar(boxWidth: number) {
  const meters = [5000, 2000, 1000, 500, 200, 100].find((m) => (m / 1000) * unitsPerKm <= boxWidth / 3) ?? 100;
  return { units: (meters / 1000) * unitsPerKm, label: meters >= 1000 ? `${meters / 1000} km` : `${meters} m` };
}
