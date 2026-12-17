import { afterEach, expect, it, vi } from "vitest";
import { executeCommand } from "../../src/features/orders/server/order-service";

afterEach(() => vi.unstubAllEnvs());

it("en el perfil comercial un pedido nuevo se rechaza antes de tocar sesión o base", async () => {
  vi.stubEnv("ONZA_ENV", "production");
  vi.stubEnv("DEMO_MODE", "false");
  vi.stubEnv("PAYMENT_PROVIDER", "mock");
  vi.stubEnv("REAL_PAYMENTS_ENABLED", "false");
  await expect(executeCommand({ action: "create", venueId: "x", items: [] })).rejects.toThrow("CHECKOUT_CLOSED");
});

it("con pagos reales declarados pero sin proveedor, también se rechaza", async () => {
  vi.stubEnv("ONZA_ENV", "production");
  vi.stubEnv("DEMO_MODE", "false");
  vi.stubEnv("PAYMENT_PROVIDER", "bac");
  vi.stubEnv("REAL_PAYMENTS_ENABLED", "true");
  await expect(executeCommand({ action: "create" })).rejects.toThrow("CHECKOUT_CLOSED");
});
