import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  branchPreviewConfigProblems,
  parseJsonc,
  DEV_PREVIEW_BRANCH_GLOB,
  DEV_PREVIEW_WRANGLER_ENV,
  isDevPreviewBranch,
  ONZA_DEV_SUPABASE_URL,
  devPreviewProblems,
} from "../../scripts/lib/dev-preview.mjs";

const ok = {
  ref: "refs/heads/claude/determined-edison-qkcp2e",
  supabaseUrl: ONZA_DEV_SUPABASE_URL,
  publishableKey: "publica-123456",
};

describe("vista previa de la rama de desarrollo: reglas de despliegue", () => {
  it("deja pasar las ramas de trabajo claude/* con la base onza-dev", () => {
    expect(devPreviewProblems(ok)).toEqual([]);
    expect(devPreviewProblems({ ...ok, ref: "refs/heads/claude/serene-bohr-guegup" })).toEqual([]);
    expect(devPreviewProblems({ ...ok, ref: "refs/heads/claude/sub/rama" })).toEqual([]);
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

  it("exige la clave publicable", () => {
    expect(devPreviewProblems({ ...ok, publishableKey: "" })).not.toEqual([]);
  });
});

describe("workflow deploy-dev-preview.yml y entorno branch-preview", () => {
  const workflow = readFileSync(
    ".github/workflows/deploy-dev-preview.yml",
    "utf8",
  );
  const wrangler = readFileSync("wrangler.jsonc", "utf8");

  it("solo se dispara desde las ramas de trabajo (claude/**) y nunca desde main", () => {
    const branches =
      /push:\s*\n\s*branches:\s*\[(.*?)\]/.exec(workflow)?.[1] ?? "";
    expect(branches.split(",").map((b) => b.trim().replace(/"/g, ""))).toEqual([
      DEV_PREVIEW_BRANCH_GLOB,
    ]);
    expect(isDevPreviewBranch("main")).toBe(false);
  });

  it("publica de una en una, sin cancelar una publicación a medias", () => {
    expect(workflow).toMatch(/group: deploy-dev-preview\s*\n\s*cancel-in-progress: false/);
  });

  it("solo despliega el entorno branch-preview: ni production, ni preview, ni los portales", () => {
    const deploys = workflow.match(/opennextjs-cloudflare deploy[^\n]*/g) ?? [];
    expect(deploys).toEqual([`opennextjs-cloudflare deploy --env ${DEV_PREVIEW_WRANGLER_ENV}`]);
    expect(workflow).not.toMatch(/--env\s+(production|preview)\b/);
    expect(workflow).not.toMatch(/inputs\.target/);
    expect(workflow).not.toMatch(/npm run cf:deploy/);
  });

  it("corre las pruebas antes de desplegar, verifica rama/base/Worker y construye sin el token", () => {
    expect(workflow).toMatch(/needs:\s*verify/);
    expect(workflow).toContain("npm run check");
    expect(workflow).toContain("tests/e2e/design-system.spec.ts tests/e2e/local-ui.spec.ts");
    expect(workflow).toMatch(/if: vars\.DEV_PREVIEW_DEPLOY_ENABLED == 'true' && startsWith\(github\.ref, 'refs\/heads\/claude\/'\)/);
    expect(workflow).toContain("environment: branch-preview");
    const assertAt = workflow.indexOf("assert-dev-preview.mjs");
    const buildAt = workflow.indexOf("npm run cf:build");
    const deployAt = workflow.indexOf("opennextjs-cloudflare deploy");
    expect(assertAt).toBeGreaterThan(0);
    expect(assertAt).toBeLessThan(buildAt);
    expect(buildAt).toBeLessThan(deployAt);
    // El token aparece una sola vez y después del build.
    expect(workflow.match(/secrets\.CLOUDFLARE_API_TOKEN/g)).toHaveLength(1);
    expect(workflow.indexOf("secrets.CLOUDFLARE_API_TOKEN")).toBeGreaterThan(deployAt);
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
