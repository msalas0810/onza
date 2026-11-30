import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DEV_PREVIEW_BRANCHES,
  DEV_PREVIEW_WRANGLER_ENV,
  ONZA_DEV_SUPABASE_URL,
  devPreviewProblems,
} from "../../scripts/lib/dev-preview.mjs";

const ok = {
  ref: `refs/heads/${DEV_PREVIEW_BRANCHES[0]}`,
  supabaseUrl: ONZA_DEV_SUPABASE_URL,
  publishableKey: "publica-123456",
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
    const deploys = workflow.match(/npm run cf:deploy:[\w-]+/g) ?? [];
    expect(deploys).toEqual([`npm run cf:deploy:${DEV_PREVIEW_WRANGLER_ENV}`]);
    expect(workflow).not.toMatch(/--env\s+(production|preview)\b/);
    expect(workflow).not.toMatch(/inputs\.target/);
  });

  it("corre las pruebas antes de desplegar y verifica la base antes de publicar", () => {
    expect(workflow).toMatch(/needs:\s*verify/);
    expect(workflow).toContain("npm run check");
    expect(workflow.indexOf("assert-dev-preview.mjs")).toBeLessThan(
      workflow.indexOf("cf:deploy:branch-preview"),
    );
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
