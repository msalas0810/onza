import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../src/app/api/health/route";

describe("/api/health", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("informa pagos simulados y el commit compilado, sin cachearlo", async () => {
    vi.stubEnv("ONZA_BUILD_COMMIT", "0123456789abcdef0123456789abcdef01234567");
    const response = GET();
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({ payments: "mock_only", profile: "demo", commit: "0123456789abcdef0123456789abcdef01234567" });
  });

  it("sin commit compilado responde null y nunca expone secretos", async () => {
    vi.stubEnv("ONZA_BUILD_COMMIT", "");
    const body = await GET().json();
    expect(body.commit).toBeNull();
    expect(JSON.stringify(body)).not.toMatch(/sbp_|sb_secret_|service_role|eyJ/);
  });
});
