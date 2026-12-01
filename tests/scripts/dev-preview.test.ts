import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  branchPreviewConfigProblems,
  parseJsonc,
  DEV_PREVIEW_BRANCHES,
  DEV_PREVIEW_WRANGLER_ENV,
  ONZA_DEV_SUPABASE_URL,
  devPreviewProblems,
} from "../../scripts/lib/dev-preview.mjs";

const ok = {
  ref: `refs/heads/${DEV_PREVIEW_BRANCHES[0]}`,
  supabaseUrl: ONZA_DEV_SUPABASE_URL,
  publishableKey: "sb_publishable_AbCdEfGhIjKlMnOp12345678",
};

describe("vista previa de la rama de desarrollo: reglas de despliegue", () => {
  it("deja pasar solo la rama de desarrollo con la base onza-dev", () => {
    expect(devPreviewProblems(ok)).toEqual([]);
  });

  it("no despliega desde main, desde otra rama ni sin rama", () => {
    for (const ref of [
      "refs/heads/main",
      "refs/heads/feat/portales",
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
  const workflow = readFileSync(
    ".github/workflows/deploy-dev-preview.yml",
    "utf8",
  );
  const wrangler = readFileSync("wrangler.jsonc", "utf8");

  it("solo se dispara desde las ramas permitidas y nunca desde main", () => {
    const branches =
      /push:\s*\n\s*branches:\s*\[(.*?)\]/.exec(workflow)?.[1] ?? "";
    expect(branches.split(",").map((b) => b.trim().replace(/"/g, ""))).toEqual(
      DEV_PREVIEW_BRANCHES,
    );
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
    expect(workflow).toMatch(
      /if: inputs\.diagnose != true && vars\.DEV_PREVIEW_DEPLOY_ENABLED == 'true' && github\.ref == 'refs\/heads\/claude\/serene-bohr-guegup'/,
    );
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

  it("el diagnóstico de variables solo imprime verdadero/falso, nunca un valor ni un secret", () => {
    const diag = workflow.slice(
      workflow.indexOf("diag-repositorio:"),
      workflow.indexOf("\n  verify:"),
    );
    expect(diag).toContain(
      "startsWith(vars.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    );
    expect(diag).not.toMatch(
      /\$\{\{ vars\.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY \}\}/,
    );
    expect(diag).not.toContain("secrets.");
    expect(diag).not.toContain("env:");
  });

  it("las variables de Supabase van solo en los pasos que las usan y la clave se valida en vivo antes de publicar", () => {
    const deployJob = workflow.slice(workflow.indexOf("\n  deploy:\n"));
    // Sin `env` a nivel de job: cada paso imprime su bloque env en el registro público.
    expect(deployJob).not.toMatch(/\n    env:/);
    const assertStep = deployJob.slice(
      deployJob.indexOf("assert-dev-preview.mjs"),
      deployJob.indexOf("npm run cf:build"),
    );
    expect(assertStep).toContain('VERIFY_SUPABASE_KEY: "1"');
    expect(assertStep).toContain("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
    expect(
      deployJob.match(/NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: \$\{\{/g),
    ).toHaveLength(2);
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
