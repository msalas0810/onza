import { describe, expect, it } from "vitest";
import { PAYMENT_PROVIDERS, realPaymentProvider } from "@/features/payments/server/registry";

const ctx = { orderId: "o", operationId: "op", merchantConfigRef: "ref", idempotencyKey: "k-123456789" };

describe("pasarelas de pago", () => {
  it("ninguna pasarela real está habilitada ni declara capacidades verificadas", () => {
    for (const p of PAYMENT_PROVIDERS) {
      expect(p.verifiedCapabilities).toEqual([]);
      if (p.kind !== "mock") {
        expect(p.status).toBe("blocked");
        expect(p.blockedBy.length).toBeGreaterThan(0);
      }
    }
  });
  it.each(["bac", "omvo_pay", "powertranz"] as const)("%s falla como no configurada en cada operación", async (kind) => {
    const p = realPaymentProvider(kind);
    expect(p.kind).toBe(kind);
    const amount = { amountMinor: 100, currency: "CRC" as const };
    await expect(p.authorize({ ...ctx, amount })).rejects.toThrow("PROVIDER_NOT_CONFIGURED");
    await expect(p.capture({ ...ctx, reference: "r", amount })).rejects.toThrow("PROVIDER_NOT_CONFIGURED");
    await expect(p.voidAuthorization({ ...ctx, reference: "r" })).rejects.toThrow("PROVIDER_NOT_CONFIGURED");
    await expect(p.refund({ ...ctx, reference: "r", amount })).rejects.toThrow("PROVIDER_NOT_CONFIGURED");
    await expect(p.getStatus({ merchantConfigRef: "ref", operationId: "op", idempotencyKey: "k-123456789" })).rejects.toThrow("PROVIDER_NOT_CONFIGURED");
  });
});
