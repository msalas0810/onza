import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { OWNER_RPCS, PARITY_MATRIX } from "@/features/platform/owner-parity";

// Superficies del propietario. Si se agrega una función de base de datos aquí, hay que clasificarla en owner-parity.ts.
const OWNER_DIRS = [
  "src/app/panel",
  "src/app/api/panel",
  "src/app/api/team",
  "src/app/api/loyalty",
  "src/features/team",
  "src/features/loyalty",
  "src/features/analytics",
  "src/features/staff",
  "src/features/delivery",
];
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });

describe("paridad propietario ↔ Mega Admin", () => {
  const used = new Set<string>();
  for (const dir of OWNER_DIRS)
    for (const f of files(dir)) for (const m of readFileSync(f, "utf8").matchAll(/\.rpc\(\s*"([a-z_]+)"/g)) used.add(m[1]);

  it("toda RPC que usa el panel del propietario está clasificada (una sola implementación, dos accesos)", () => {
    const missing = [...used].filter((n) => !(n in OWNER_RPCS)).sort();
    expect(missing, `RPC sin clasificar en src/features/platform/owner-parity.ts: ${missing.join(", ")}`).toEqual([]);
  });

  it("no quedan entradas obsoletas en la matriz", () => {
    const stale = Object.keys(OWNER_RPCS).filter((n) => !used.has(n));
    expect(stale, `RPC que ya nadie usa: ${stale.join(", ")}`).toEqual([]);
  });

  it("la matriz documenta cada área", () => {
    expect(PARITY_MATRIX.length).toBeGreaterThan(8);
    for (const row of PARITY_MATRIX) expect(row.mega.length).toBeGreaterThan(5);
  });
});
