import { describe, expect, it } from "vitest";
import { assetOrigins, contentSecurityPolicy, securityHeaders, supabaseOrigins } from "../../src/lib/security-headers";

const prod = { NODE_ENV: "production", NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co" };
const directives = (csp: string) =>
  Object.fromEntries(csp.split("; ").map((d) => [d.split(" ")[0], d.split(" ").slice(1)]));

describe("cabeceras de seguridad", () => {
  it("la CSP cierra scripts, conexiones y marcos a orígenes conocidos", () => {
    const d = directives(contentSecurityPolicy(prod));
    expect(d["default-src"]).toEqual(["'self'"]);
    expect(d["script-src"]).toEqual(["'self'", "'unsafe-inline'", "https://accounts.google.com"]);
    expect(d["connect-src"]).toEqual(["'self'", "https://abc.supabase.co", "wss://abc.supabase.co", "https://accounts.google.com"]);
    expect(d["frame-src"]).toEqual(["https://accounts.google.com"]);
    expect(d["frame-ancestors"]).toEqual(["'none'"]);
    expect(d["object-src"]).toEqual(["'none'"]);
    expect(d["base-uri"]).toEqual(["'self'"]);
    expect(d["form-action"]).toEqual(["'self'"]);
  });

  it("'unsafe-eval' solo en desarrollo; nunca en producción", () => {
    expect(contentSecurityPolicy(prod)).not.toContain("unsafe-eval");
    expect(directives(contentSecurityPolicy({ ...prod, NODE_ENV: "development" }))["script-src"]).toContain("'unsafe-eval'");
  });

  it("no admite comodines ni orígenes mal formados", () => {
    const csp = contentSecurityPolicy({ ...prod, AVATAR_ASSET_ORIGINS: "https://cdn.ejemplo.com, *, http://inseguro.com, javascript:alert(1)" });
    expect(csp).not.toMatch(/(^|\s)\*(\s|;|$)/);
    expect(csp).not.toContain("http://inseguro.com");
    expect(csp).not.toContain("javascript:");
    expect(directives(csp)["img-src"]).toContain("https://cdn.ejemplo.com");
    expect(assetOrigins("https://a.com,https://b.com/ruta")).toEqual(["https://a.com"]);
    expect(supabaseOrigins("no es una url")).toEqual({ https: "", wss: "" });
    expect(supabaseOrigins("ftp://x.com")).toEqual({ https: "", wss: "" });
  });

  it("todas las respuestas llevan HSTS, nosniff, DENY, COOP y CSP", () => {
    const keys = Object.fromEntries(securityHeaders(prod).map((h) => [h.key, h.value]));
    expect(keys["Strict-Transport-Security"]).toBe("max-age=31536000; includeSubDomains");
    expect(keys["X-Content-Type-Options"]).toBe("nosniff");
    expect(keys["X-Frame-Options"]).toBe("DENY");
    expect(keys["Cross-Origin-Opener-Policy"]).toBe("same-origin-allow-popups");
    expect(keys["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(keys["Content-Security-Policy"]).toContain("script-src");
  });

  // «Usar mi ubicación» y el lector de QR dependen de esto; con `()` el navegador los niega aunque la persona los permita.
  it("cámara y ubicación quedan disponibles solo para la propia app; micrófono para nadie", () => {
    const policy = securityHeaders(prod).find((h) => h.key === "Permissions-Policy")?.value;
    expect(policy).toBe("camera=(self), microphone=(), geolocation=(self)");
  });
  it("por defecto nadie puede enmarcar la app; las pantallas del Mega Admin solo el mismo origen", () => {
    const deny = securityHeaders(prod);
    expect(deny.find((h) => h.key === "X-Frame-Options")?.value).toBe("DENY");
    expect(directives(contentSecurityPolicy(prod))["frame-ancestors"]).toEqual(["'none'"]);
    const same = securityHeaders(prod, "same-origin");
    expect(same.find((h) => h.key === "X-Frame-Options")?.value).toBe("SAMEORIGIN");
    expect(directives(same.find((h) => h.key === "Content-Security-Policy")!.value)["frame-ancestors"]).toEqual(["'self'"]);
    expect(directives(same.find((h) => h.key === "Content-Security-Policy")!.value)["frame-src"]).toEqual(["'self'", "https://accounts.google.com"]);
    expect(directives(contentSecurityPolicy(prod))["frame-src"]).toEqual(["https://accounts.google.com"]);
  });
});
