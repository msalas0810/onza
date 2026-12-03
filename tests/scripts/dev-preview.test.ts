import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  branchPreviewConfigProblems,
  parseJsonc,
  DEV_PREVIEW_BRANCH,
  DEV_PREVIEW_WRANGLER_ENV,
  isDevPreviewBranch,
  ONZA_DEV_SUPABASE_URL,
  devPreviewProblems,
} from "../../scripts/lib/dev-preview.mjs";
import { PUBLIC_ENV_FILE, publicEnvProblems } from "../../scripts/deploy/load-public-env.mjs";

/** Texto de un archivo con finales de línea `\n`: en Windows, git lo deja con `\r\n`. */
const readText = (path: string) => readFileSync(path, "utf8").replace(/\r\n/g, "\n");

const ok = {
  ref: `refs/heads/${DEV_PREVIEW_BRANCH}`,
  supabaseUrl: ONZA_DEV_SUPABASE_URL,
  publishableKey: "sb_publishable_AbCdEfGhIjKlMnOp12345678",
};

describe("vista previa de la rama de desarrollo: reglas de despliegue", () => {
  it("deja pasar solo la rama de desarrollo autorizada con la base onza-dev", () => {
    expect(DEV_PREVIEW_BRANCH).toBe("claude/serene-bohr-guegup");
    expect(devPreviewProblems(ok)).toEqual([]);
  });

  it("otras ramas de trabajo claude/* ya no publican la vista previa", () => {
    for (const branch of ["claude/determined-edison-qkcp2e", "claude/fervent-dijkstra-kp6nod", "claude/sub/rama", "claude/serene-bohr-guegup-2", "claude/serene-bohr-guegup/x"])
      expect(devPreviewProblems({ ...ok, ref: `refs/heads/${branch}` }), branch).not.toEqual([]);
  });

  it("no despliega desde main, desde otra rama ni sin rama", () => {
    for (const ref of [
      "refs/heads/main",
      "refs/heads/feat/portales",
      "refs/heads/claude",
      "refs/heads/claude/",
      "refs/heads/claude/../main",
      "refs/heads/claude//x",
      "refs/heads/claude-x/y",
      "refs/heads/xclaude/y",
      "refs/heads/CLAUDE/x",
      "refs/tags/claude/v1",
      "refs/pull/5/merge",
      "refs/tags/v1",
      "",
      undefined,
    ])
      expect(devPreviewProblems({ ...ok, ref })).not.toEqual([]);
  });

  it("no despliega contra otra base ni sin URL", () => {
    for (const supabaseUrl of [
      "https://otro.supabase.co",
      "http://127.0.0.1:54321",
      "",
      undefined,
    ])
      expect(devPreviewProblems({ ...ok, supabaseUrl })).not.toEqual([]);
  });

  it("rechaza una clave con forma de secreto o de otro tipo, sin repetir el valor", () => {
    const secret = "sbp_" + "0123456789abcdef".repeat(2) + "01234567";
    const problems = devPreviewProblems({ ...ok, publishableKey: secret });
    expect(problems).toHaveLength(1);
    expect(problems.join(" ")).toContain("token personal de Supabase");
    expect(problems.join(" ")).not.toContain(secret);
    expect(
      devPreviewProblems({ ...ok, publishableKey: "una-clave-cualquiera" }),
    ).toHaveLength(1);
  });

  it("exige la clave publicable", () => {
    expect(devPreviewProblems({ ...ok, publishableKey: "" })).not.toEqual([]);
  });
});

describe("workflow deploy-dev-preview.yml y entorno branch-preview", () => {
  const workflow = readText(".github/workflows/deploy-dev-preview.yml");
  const wrangler = readText("wrangler.jsonc");

  it("solo se dispara desde la rama autorizada y nunca desde main ni desde un comodín", () => {
    const branches =
      /push:\s*\n\s*branches:\s*\[(.*?)\]/.exec(workflow)?.[1] ?? "";
    expect(branches.split(",").map((b) => b.trim().replace(/"/g, ""))).toEqual([
      DEV_PREVIEW_BRANCH,
    ]);
    expect(isDevPreviewBranch("main")).toBe(false);
    expect(isDevPreviewBranch(DEV_PREVIEW_BRANCH)).toBe(true);
  });

  it("publica de una en una, sin cancelar una publicación a medias", () => {
    expect(workflow).toMatch(/group: deploy-dev-preview\s*\n\s*cancel-in-progress: false/);
  });

  it("solo despliega el entorno branch-preview: ni production, ni preview, ni los portales", () => {
    const deploys = workflow.match(/opennextjs-cloudflare deploy[^\n]*/g) ?? [];
    expect(deploys).toEqual([
      `opennextjs-cloudflare deploy --env ${DEV_PREVIEW_WRANGLER_ENV}`,
    ]);
    expect(workflow).not.toMatch(/--env\s+(production|preview)\b/);
    expect(workflow).not.toMatch(/inputs\.target/);
    expect(workflow).not.toMatch(/npm run cf:deploy/);
  });

  it("corre las pruebas antes de desplegar, verifica rama/base/Worker y construye sin el token", () => {
    expect(workflow).toMatch(/needs:\s*verify/);
    expect(workflow).toContain("npm run check");
    expect(workflow).toContain("tests/e2e/design-system.spec.ts tests/e2e/local-ui.spec.ts");
    expect(workflow).toMatch(/if: vars\.DEV_PREVIEW_DEPLOY_ENABLED == 'true' && github\.ref == 'refs\/heads\/claude\/serene-bohr-guegup'/);
    expect(workflow).not.toContain("startsWith(github.ref");
    expect(workflow).toContain("environment: branch-preview");
    const assertAt = workflow.indexOf("assert-dev-preview.mjs");
    const buildAt = workflow.indexOf("npm run cf:build");
    const deployAt = workflow.indexOf("opennextjs-cloudflare deploy");
    expect(assertAt).toBeGreaterThan(0);
    expect(assertAt).toBeLessThan(buildAt);
    expect(buildAt).toBeLessThan(deployAt);
    // El token aparece una sola vez y después del build.
    expect(workflow.match(/secrets\.CLOUDFLARE_API_TOKEN/g)).toHaveLength(1);
    expect(workflow.indexOf("secrets.CLOUDFLARE_API_TOKEN")).toBeGreaterThan(
      deployAt,
    );
  });

  it("la guarda rechaza un entorno branch-preview que apunte a otro Worker o a pagos reales", () => {
    const config = parseJsonc(wrangler);
    expect(branchPreviewConfigProblems(config)).toEqual([]);
    const bad = structuredClone(config);
    bad.env["branch-preview"].name = "onza";
    bad.env["branch-preview"].vars.REAL_PAYMENTS_ENABLED = "true";
    bad.env["branch-preview"].vars.DEMO_LOGIN_ENABLED = "true";
    expect(branchPreviewConfigProblems(bad)).toHaveLength(3);
    expect(branchPreviewConfigProblems({ env: {} })).toHaveLength(1);
  });

  it("la clave publicable no pasa por ningún bloque `env` del registro y se valida en vivo antes de publicar", () => {
    const deployJob = workflow.slice(workflow.indexOf("\n  deploy:\n"));
    // Sin `env` a nivel de job: cada paso imprime su bloque env en el registro público.
    expect(deployJob).not.toMatch(/\n    env:/);
    // La clave y la URL llegan por $GITHUB_ENV (load-public-env.mjs), que no se imprime: ningún paso las declara en `env`.
    expect(deployJob).not.toMatch(/NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
    expect(deployJob).not.toMatch(/NEXT_PUBLIC_SUPABASE_URL/);
    const assertStep = deployJob.slice(
      deployJob.indexOf("run: node scripts/deploy/assert-dev-preview.mjs"),
      deployJob.indexOf("run: npm run cf:build"),
    );
    expect(assertStep).toContain('VERIFY_SUPABASE_KEY: "1"');
  });

  it("el Worker de la vista previa tiene nombre propio y pagos reales apagados", () => {
    const block =
      /"branch-preview":\s*\{[\s\S]*?"vars":\s*\{[\s\S]*?\}\s*\}/.exec(
        wrangler,
      )?.[0] ?? "";
    expect(block).toContain('"name": "onza-branch-preview"');
    expect(block).toContain('"service": "onza-branch-preview"');
    expect(block).toContain('"REAL_PAYMENTS_ENABLED": "false"');
    expect(block).toContain('"PAYMENT_PROVIDER": "mock"');
    expect(block).not.toMatch(/"name": "onza"[,\s]/);
  });
});

describe("configuración pública de la vista previa (sin depender de variables del repositorio)", () => {
  const workflow = readText(".github/workflows/deploy-dev-preview.yml");

  it("el workflow no lee las variables de Supabase del repositorio: GitHub las imprime en un registro público", () => {
    expect(workflow).not.toMatch(/vars\.NEXT_PUBLIC_SUPABASE/);
    const loadAt = workflow.indexOf("run: node scripts/deploy/load-public-env.mjs");
    expect(loadAt).toBeGreaterThan(0);
    expect(loadAt).toBeLessThan(workflow.indexOf("run: node scripts/deploy/assert-dev-preview.mjs"));
    expect(loadAt).toBeLessThan(workflow.indexOf("run: npm run cf:build"));
  });

  it("el archivo versionado trae la URL de onza-dev y una clave con forma de publicable, y nada más", () => {
    const config = JSON.parse(readFileSync(PUBLIC_ENV_FILE, "utf8"));
    expect(publicEnvProblems(config)).toEqual([]);
    expect(config.NEXT_PUBLIC_SUPABASE_URL).toBe(ONZA_DEV_SUPABASE_URL);
    expect(config.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).toMatch(/^sb_publishable_/);
  });

  it("rechaza otra URL, un token personal, una clave secreta, una clave vacía y variables extra", () => {
    const base = JSON.parse(readFileSync(PUBLIC_ENV_FILE, "utf8"));
    const personal = "sbp_" + "0123456789abcdef".repeat(3).slice(0, 40);
    const secret = ["sb", "secret", ""].join("_") + "AbCdEfGhIjKlMnOp12345678";
    for (const bad of [
      { ...base, NEXT_PUBLIC_SUPABASE_URL: "https://otro.supabase.co" },
      { ...base, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: personal },
      { ...base, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: secret },
      { ...base, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "" },
      { ...base, SUPABASE_SERVICE_ROLE_KEY: "x" },
    ])
      expect(publicEnvProblems(bad)).not.toEqual([]);
    // Los mensajes nunca repiten el valor rechazado.
    expect(JSON.stringify(publicEnvProblems({ ...base, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: personal }))).not.toContain(personal);
  });
});
