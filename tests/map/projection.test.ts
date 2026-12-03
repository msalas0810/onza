import { describe, expect, it } from "vitest";
import { CR_PROVINCES, CR_VIEW } from "@/features/map/costa-rica";
import { cluster, COUNTRY, frame, insideCostaRica, labelPlaces, METRO, scaleBar, toMap, unitsPerKm } from "@/features/map/projection";

const sanJose = { latitude: 9.933, longitude: -84.08 };
const liberia = { latitude: 10.634, longitude: -85.437 };

describe("mapa de Costa Rica", () => {
  it("trae las siete provincias con contorno", () => {
    expect(CR_PROVINCES.map((p) => p.name).sort()).toEqual(
      ["Alajuela", "Cartago", "Guanacaste", "Heredia", "Limón", "Puntarenas", "San José"],
    );
    for (const p of CR_PROVINCES) expect(p.d.startsWith("M")).toBe(true);
  });
  it("proyecta con el norte arriba y el oeste a la izquierda, dentro del lienzo", () => {
    const a = toMap(sanJose);
    const b = toMap(liberia);
    expect(b.y).toBeLessThan(a.y);
    expect(b.x).toBeLessThan(a.x);
    for (const p of [a, b]) {
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(CR_VIEW.width);
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(CR_VIEW.height);
    }
  });
  it("no dibuja puntos fuera del país", () => {
    expect(insideCostaRica(sanJose)).toBe(true);
    expect(insideCostaRica({ latitude: 40.4, longitude: -3.7 })).toBe(false);
    expect(cluster([{ latitude: 40.4, longitude: -3.7 }], 10)).toEqual([]);
  });
  it("el área metropolitana incluye San José y deja Liberia fuera", () => {
    const inside = (p: { x: number; y: number }) =>
      p.x >= METRO.x && p.x <= METRO.x + METRO.width && p.y >= METRO.y && p.y <= METRO.y + METRO.height;
    expect(inside(toMap(sanJose))).toBe(true);
    expect(inside(toMap(liberia))).toBe(false);
  });
  it("agrupa los locales que quedarían encimados y los separa al acercar", () => {
    const near = [sanJose, { latitude: 9.934, longitude: -84.079 }];
    expect(cluster(near, 30 * (METRO.width / 360))).toHaveLength(1);
    const close = frame(near);
    expect(close.width).toBeGreaterThanOrEqual(1.2 * unitsPerKm - 1e-9);
    expect(cluster(near, 30 * (close.width / 360))).toHaveLength(2);
    expect(frame([])).toEqual(COUNTRY);
  });
  it("la barra de escala nunca pasa de un tercio del ancho y es una distancia redonda", () => {
    for (const km of [1.2, 3, 12, 30]) {
      const bar = scaleBar(km * unitsPerKm);
      expect(bar.units).toBeLessThanOrEqual((km * unitsPerKm) / 3);
      expect(bar.label).toMatch(/^(100|200|500) m$|^(1|2|5) km$/);
    }
  });
  it("omite los nombres que se pisarían entre sí o taparían un local, respetando la prioridad", () => {
    const heredia = { latitude: 9.998, longitude: -84.117 };
    const px = COUNTRY.width / 360;
    expect(labelPlaces([sanJose, heredia, liberia], [], px)).toHaveLength(2);
    expect(labelPlaces([sanJose, heredia, liberia], [], px)[0]).toMatchObject(sanJose);
    expect(labelPlaces([liberia], [toMap(liberia)], px)).toEqual([]);
  });
});
