import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Reglas para todos los workflows de GitHub Actions (auditoría del 2026-11-30). Lectura de texto, sin dependencias de YAML:
 * cada job empieza con dos espacios y cada paso con «      - ».
 */
const DIR = ".github/workflows";
const workflows = readdirSync(DIR)
  .filter((f) => f.endsWith(".yml") || f.endsWith(".yaml"))
  .map((f) => ({ file: f, text: readFileSync(`${DIR}/${f}`, "utf8") }));

function jobs(text: string) {
  const body = text.slice(text.indexOf("\njobs:\n") + 7);
  return body
    .split(/\n(?=  [A-Za-z0-9_-]+:\s*\n)/)
    .map((chunk) => ({ name: chunk.trim().split(":")[0], text: chunk }));
}
const steps = (job: string) => job.split(/\n(?=      - )/).slice(1);

describe("workflows de GitHub Actions", () => {
  it("existen y todos limitan el token de GitHub a lectura", () => {
    expect(workflows.length).toBeGreaterThan(0);
    for (const { file, text } of workflows) {
      expect(text, file).toMatch(/\npermissions:\n  contents: read\n/);
      expect(text, file).not.toMatch(/contents:\s*write|id-token:\s*write|actions:\s*write/);
    }
  });

  it("ninguno usa disparadores que corren código ajeno con secrets", () => {
    for (const { file, text } of workflows) expect(text, file).not.toMatch(/pull_request_target|workflow_run/);
  });

  it("el token de Cloudflare solo aparece en el paso que publica, en un job con environment y cerrojo de rama", () => {
    let deployJobs = 0;
    for (const { file, text } of workflows) {
      for (const job of jobs(text)) {
        if (!job.text.includes("secrets.CLOUDFLARE_API_TOKEN")) continue;
        deployJobs++;
        const where = `${file} → ${job.name}`;
        expect(job.text, where).toMatch(/\n    environment: /);
        // Cerrojo de rama: igualdad exacta con una rama, o (solo la vista previa de desarrollo) el prefijo de ramas de trabajo.
        expect(job.text, where).toMatch(
          /\n    if: [^\n]*(github\.ref == 'refs\/heads\/[^']+'|startsWith\(github\.ref, 'refs\/heads\/claude\/'\))/,
        );
        if (job.text.includes("startsWith(github.ref"))
          expect(job.text, where).toMatch(/environment: branch-preview/);
        // Ni a nivel de workflow ni de job: solo en el `env` del paso de publicación.
        expect(text.slice(0, text.indexOf("\njobs:\n")), where).not.toContain("CLOUDFLARE_API_TOKEN");
        for (const step of steps(job.text)) {
          if (step.includes("secrets.CLOUDFLARE_API_TOKEN")) expect(step, where).toMatch(/opennextjs-cloudflare deploy/);
          else expect(step, where).not.toMatch(/opennextjs-cloudflare deploy|wrangler deploy/);
          if (step.includes("actions/checkout")) expect(step, where).toMatch(/persist-credentials: false/);
        }
      }
    }
    expect(deployJobs).toBeGreaterThanOrEqual(3);
  });

  it("producción solo se publica desde main", () => {
    let checked = 0;
    for (const { file, text } of workflows) {
      for (const job of jobs(text)) {
        const commands = (job.text.match(/opennextjs-cloudflare deploy[^\n]*/g) ?? []).join("\n");
        // Un paso que puede publicar production: lo nombra, o toma el entorno de una variable.
        if (!/production|\$TARGET|inputs\.target/.test(commands)) continue;
        checked++;
        expect(job.text, `${file} → ${job.name}`).toMatch(/github\.ref == 'refs\/heads\/main'/);
      }
    }
    expect(checked).toBe(1);
  });
});
