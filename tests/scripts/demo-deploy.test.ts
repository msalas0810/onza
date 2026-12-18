import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  demoConfigProblems,
  parseJsonc,
  DEMO_BRANCH,
  DEMO_WRANGLER_ENV,
  DEMO_WORKER,
  isDemoBranch,
  ONZA_DEV_SUPABASE_URL,
  demoProblems,
} from "../../scripts/lib/demo-deploy.mjs";
import { PUBLIC_ENV_FILE, publicEnvProblems } from "../../scripts/deploy/load-public-env.mjs";

/** Texto de un archivo con finales de línea `\n`: en Windows, git lo deja con `\r\n`. */
const readText = (path: string) => readFileSync(path, "utf8").replace(/\r\n/g, "\n");

const ok = {
  ref: `refs/heads/${DEMO_BRANCH}`,
  supabaseUrl: ONZA_DEV_SUPABASE_URL,
  publishableKey: "sb_publishable_AbCdEfGhIjKlMnOp12345678",
};

describe("demo estable: reglas de despliegue", () => {
  it("solo publica main con la base onza-dev", () => {
    expect(DEMO_BRANCH).toBe("main");
    expect(demoProblems(ok)).toEqual([]);
  });

  it("no publica desde dev, ramas de sesión, etiquetas ni PR", () => {
    for (const ref of [
      "refs/heads/dev",
      "refs/heads/claude/serene-bohr-guegup",
      "refs/heads/main-2",
      "refs/heads/main/x",
      "refs/heads/MAIN",
      "refs/tags/main",
      "refs/pull/5/merge",
      "",
      undefined,
    ])
      expect(demoProblems({ ...ok, ref }), String(ref)).not.toEqual([]);
  });

  it("no publica contra otra base ni sin URL", () => {
    for (const supabaseUrl of ["https://otro.supabase.co", "http://127.0.0.1:54321", "", undefined])
      expect(demoProblems({ ...ok, supabaseUrl })).not.toEqual([]);
  });

  it("rechaza una clave con forma de secreto sin repetir el valor", () => {
    const secret = "sbp_" + "0123456789abcdef".repeat(2) + "01234567";
    const problems = demoProblems({ ...ok, publishableKey: secret });
    expect(problems).toHaveLength(1);
    expect(problems.join(" ")).not.toContain(secret);
    expect(demoProblems({ ...ok, publishableKey: "" })).not.toEqual([]);
  });
});

describe("workflow deploy-demo.yml y entorno demo", () => {
  const workflow = readText(".github/workflows/deploy-demo.yml");
  const configs = ["wrangler.jsonc", "wrangler.session.jsonc"].map((f) => ({ f, config: parseJsonc(readText(f)) }));

  it("se dispara solo con main", () => {
    const branches = /push:\s*\n\s*branches:\s*\[(.*?)\]/.exec(workflow)?.[1] ?? "";
    expect(branches.split(",").map((b) => b.trim())).toEqual([DEMO_BRANCH]);
    expect(isDemoBranch("dev")).toBe(false);
    expect(workflow).toMatch(/if: vars\.DEV_PREVIEW_DEPLOY_ENABLED == 'true' && github\.ref == 'refs\/heads\/main'/);
  });

  it("publica de una en una y solo el entorno demo", () => {
    expect(workflow).toMatch(/group: deploy-demo\s*\n\s*cancel-in-progress: false/);
    expect(workflow.match(/opennextjs-cloudflare deploy[^\n]*/g) ?? []).toEqual([
      `opennextjs-cloudflare deploy --env ${DEMO_WRANGLER_ENV}`,
    ]);
    expect(workflow).not.toMatch(/--env\s+production\b/);
  });

  it("prueba antes de publicar, verifica rama/base/Worker y construye sin el token", () => {
    expect(workflow).toMatch(/needs:\s*verify/);
    expect(workflow).toContain("npm run check");
    const assertAt = workflow.indexOf("assert-demo.mjs");
    const buildAt = workflow.indexOf("npm run cf:build");
    const deployAt = workflow.indexOf("opennextjs-cloudflare deploy");
    expect(assertAt).toBeGreaterThan(0);
    expect(assertAt).toBeLessThan(buildAt);
    expect(buildAt).toBeLessThan(deployAt);
    expect(workflow.match(/secrets\.CLOUDFLARE_API_TOKEN/g)).toHaveLength(1);
    expect(workflow.indexOf("secrets.CLOUDFLARE_API_TOKEN")).toBeGreaterThan(deployAt);
  });

  it("la clave publicable no pasa por bloques `env` impresos en el registro", () => {
    const deployJob = workflow.slice(workflow.indexOf("\n  deploy:\n"));
    expect(deployJob).not.toMatch(/\n    env:/);
    expect(deployJob).not.toMatch(/NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY|NEXT_PUBLIC_SUPABASE_URL|vars\.NEXT_PUBLIC/);
  });

  it("los dos archivos de Wrangler publican el mismo Worker con las mismas variables y la guarda rechaza desvíos", () => {
    for (const { f, config } of configs) expect(demoConfigProblems(config), f).toEqual([]);
    expect(configs[0].config.env.demo.vars).toEqual(configs[1].config.env.demo.vars);
    expect(configs[0].config.env.demo.name).toBe(DEMO_WORKER);
    const bad = structuredClone(configs[0].config);
    bad.env.demo.name = "onza";
    bad.env.demo.vars.REAL_PAYMENTS_ENABLED = "true";
    bad.env.demo.vars.DEMO_LOGIN_ENABLED = "true";
    bad.env.demo.vars.ONZA_SOCIAL = "true";
    bad.env.demo.vars.ONZA_REWARDS_PILOT = "true";
    expect(demoConfigProblems(bad)).toHaveLength(5);
    expect(demoConfigProblems({ env: {} })).toHaveLength(1);
  });

  it("wrangler.jsonc solo tiene demo y producción", () => {
    expect(Object.keys(configs[0].config.env).sort()).toEqual(["demo", "production"]);
  });
});

describe("configuración pública de la demo", () => {
  it("el archivo versionado trae la URL de onza-dev y una clave publicable, y nada más", () => {
    const config = JSON.parse(readFileSync(PUBLIC_ENV_FILE, "utf8"));
    expect(publicEnvProblems(config)).toEqual([]);
    expect(config.NEXT_PUBLIC_SUPABASE_URL).toBe(ONZA_DEV_SUPABASE_URL);
  });

  it("rechaza otra URL, un token personal, una clave secreta y variables extra", () => {
    const base = JSON.parse(readFileSync(PUBLIC_ENV_FILE, "utf8"));
    const personal = "sbp_" + "0123456789abcdef".repeat(3).slice(0, 40);
    const secret = ["sb", "secret", ""].join("_") + "AbCdEfGhIjKlMnOp12345678";
    for (const bad of [
      { ...base, NEXT_PUBLIC_SUPABASE_URL: "https://otro.supabase.co" },
      { ...base, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: personal },
      { ...base, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: secret },
      { ...base, SUPABASE_SERVICE_ROLE_KEY: "x" },
    ])
      expect(publicEnvProblems(bad)).not.toEqual([]);
    expect(JSON.stringify(publicEnvProblems({ ...base, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: personal }))).not.toContain(personal);
  });
});
