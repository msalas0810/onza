import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  publishableKeyProblems,
  secretShapedSupabaseKey,
  secretsInText,
} from "../../scripts/lib/supabase-keys.mjs";

const jwt = (role: string) =>
  [
    "eyJhbGciOiJIUzI1NiJ9",
    Buffer.from(JSON.stringify({ role, iss: "supabase" })).toString(
      "base64url",
    ),
    "firmaFirmaFirma",
  ].join(".");
const PAT = "sbp_" + "0123456789abcdef".repeat(2) + "01234567";
const MODERN = "sb_publishable_AbCdEfGhIjKlMnOp12345678";

// Clave ficticia armada en tiempo de ejecución: el literal completo en el archivo lo marcaría el escáner de secretos de CI.
const FAKE_SB_SECRET = ["sb", "secret", ""].join("_");

describe("claves de Supabase que no pueden llegar al JavaScript público", () => {
  it("reconoce un token personal, una clave secreta y un service_role", () => {
    expect(secretShapedSupabaseKey(PAT)).toMatch(/token personal/);
    expect(
      secretShapedSupabaseKey(FAKE_SB_SECRET + "AbCdEfGhIjKlMnOp12345678"),
    ).toMatch(/secreta/);
    expect(secretShapedSupabaseKey(jwt("service_role"))).toMatch(
      /service_role/,
    );
  });

  it("no confunde una clave publicable ni un valor de relleno con un secreto", () => {
    expect(secretShapedSupabaseKey(MODERN)).toBeNull();
    expect(secretShapedSupabaseKey(jwt("anon"))).toBeNull();
    expect(secretShapedSupabaseKey("ci-placeholder")).toBeNull();
    expect(secretShapedSupabaseKey(undefined)).toBeNull();
  });

  it("acepta solo claves publicables y nunca repite el valor en el mensaje", () => {
    expect(publishableKeyProblems(MODERN)).toEqual([]);
    expect(publishableKeyProblems(jwt("anon"))).toEqual([]);
    for (const bad of [
      PAT,
      FAKE_SB_SECRET + "AbCdEfGhIjKlMnOp12345678",
      jwt("service_role"),
      "ci-placeholder",
      "",
      undefined,
    ]) {
      const problems = publishableKeyProblems(bad);
      expect(problems.length).toBeGreaterThan(0);
      if (bad) expect(problems.join(" ")).not.toContain(bad);
    }
  });

  it("encuentra secretos dentro del texto de un bundle, sin devolver los valores", () => {
    const bundle = `var a="${MODERN}";var b="${PAT}";var c="${jwt("service_role")}";var d="${jwt("anon")}";`;
    const found = secretsInText(bundle);
    expect(found).toEqual(
      expect.arrayContaining(["token personal sbp_", "JWT service_role"]),
    );
    expect(found.join(" ")).not.toContain(PAT);
    expect(secretsInText(`var a="${MODERN}";var d="${jwt("anon")}"`)).toEqual(
      [],
    );
  });

  it("cf-build corta antes de compilar y escanea el bundle (todo despliegue de Workers pasa por ahí)", () => {
    const source = readFileSync("scripts/deploy/cf-build.mjs", "utf8");
    // La guarda de forma de secreto corre siempre (también en los workflows sin ONZA_BUILD_TARGET); la de despliegue la suma.
    const guardAt = source.indexOf("secretShapedSupabaseKey(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)");
    const targetAt = source.indexOf('process.env.ONZA_BUILD_TARGET === "deploy"');
    const deployGuardAt = source.indexOf("deployBuildProblems(process.env)");
    const buildAt = source.indexOf('"opennextjs-cloudflare", "build"');
    expect(guardAt).toBeGreaterThan(0);
    expect(guardAt).toBeLessThan(targetAt);
    expect(deployGuardAt).toBeLessThan(buildAt);
    expect(guardAt).toBeLessThan(buildAt);
    expect(source).toContain("secretsInText(content)");
  });
});
