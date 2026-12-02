import { describe, expect, it } from "vitest";
import { deployBuildProblems } from "../../scripts/lib/build-config.mjs";
import { publicOnlyNextEnv } from "../../scripts/lib/worker-env.mjs";

const SHA = "a28fc2e0123456789abcdef0123456789abcdef0";
const ok = {
  NEXT_PUBLIC_SUPABASE_URL: "https://ukdjuubekpanizcmppod.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_c4Wq3kJMotD9YX5C5GqCOA_LBDGc2G-",
  GITHUB_SHA: SHA,
};

describe("build de despliegue: configuración obligatoria", () => {
  it("deja pasar con URL de proyecto, clave publicable y commit completo", () => {
    expect(deployBuildProblems(ok)).toEqual([]);
  });

  it("rechaza un build sin URL ni clave (el caso de SUPABASE_NOT_CONFIGURED)", () => {
    const problems = deployBuildProblems({ GITHUB_SHA: SHA });
    expect(problems.join("\n")).toMatch(/NEXT_PUBLIC_SUPABASE_URL/);
    expect(problems.join("\n")).toMatch(/NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
  });

  it("rechaza una URL que no es de un proyecto alojado de Supabase", () => {
    expect(deployBuildProblems({ ...ok, NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" })).toEqual([
      "NEXT_PUBLIC_SUPABASE_URL no es https://<ref>.supabase.co.",
    ]);
  });

  it("rechaza un token personal o service_role disfrazado de clave publicable, sin imprimirlo", () => {
    const token = `sbp_${"a".repeat(40)}`;
    const problems = deployBuildProblems({ ...ok, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: token });
    expect(problems.join("\n")).toMatch(/token personal/);
    expect(problems.join("\n")).not.toContain(token);
  });

  it("rechaza un commit ausente o no completo (commit: null en /api/health)", () => {
    expect(deployBuildProblems({ ...ok, GITHUB_SHA: "" })).toHaveLength(1);
    expect(deployBuildProblems({ ...ok, GITHUB_SHA: "a28fc2e" })).toHaveLength(1);
  });
});

describe("bundle del Worker: el commit sobrevive al filtro", () => {
  it("conserva ONZA_BUILD_COMMIT junto a las NEXT_PUBLIC_* y quita el resto", () => {
    const source = `export const production = {"NEXT_PUBLIC_SUPABASE_URL":"https://p.example","ONZA_BUILD_COMMIT":"${SHA}","SUPABASE_SERVICE_ROLE_KEY":"x-secret"};\n`;
    expect(publicOnlyNextEnv(source)).toBe(
      `export const production = {"NEXT_PUBLIC_SUPABASE_URL":"https://p.example","ONZA_BUILD_COMMIT":"${SHA}"};\n`,
    );
  });
});
