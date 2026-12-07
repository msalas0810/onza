import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// La migración más reciente tiene que entrar en las tres listas: si falta en el simulador, la demo local
// falla en silencio (la función «no existe») aunque las pruebas de PGlite pasen. Las listas dejan afuera
// a propósito algunas migraciones viejas (Storage, Realtime), por eso se comprueba solo la última.
const LISTS = ["scripts/local-shim/index.mjs", "tests/db/helpers.ts", "scripts/db/generate-db-types.mjs"];

describe("listas de migraciones", () => {
  const latest = readdirSync("supabase/migrations")
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .at(-1);
  for (const list of LISTS)
    it(`${list} carga la última migración`, () => {
      expect(readFileSync(list, "utf8")).toContain(`"${latest}"`);
    });
});
