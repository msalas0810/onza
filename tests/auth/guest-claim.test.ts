import { describe, expect, it, vi } from "vitest";
import { claimGuestOrders } from "@/lib/auth/guest-claim";

const login = { userId: "10000000-0000-4000-8000-0000000000aa", scope: "customer" as const };

describe("invitado que entra con Google", () => {
  it("traslada los pedidos del invitado a la cuenta nueva", async () => {
    const rpc = vi.fn(async () => ({ data: 2, error: null }));
    expect(await claimGuestOrders(rpc, "guest-id", login)).toBe(2);
    expect(rpc).toHaveBeenCalledWith("claim_guest_orders", { p_guest: "guest-id", p_user: login.userId });
  });

  it("sin sesión de invitado, en negocios o en plataforma no pide nada", async () => {
    const rpc = vi.fn(async () => ({ data: 1, error: null }));
    expect(await claimGuestOrders(rpc, null, login)).toBe(0);
    expect(await claimGuestOrders(rpc, "guest-id", { ...login, scope: "company" })).toBe(0);
    expect(await claimGuestOrders(rpc, "guest-id", { ...login, scope: "operator" })).toBe(0);
    expect(await claimGuestOrders(rpc, login.userId, login)).toBe(0);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("nunca rompe el inicio de sesión: un error de la base o una excepción dan 0", async () => {
    expect(await claimGuestOrders(async () => ({ data: null, error: { message: "NOT_AUTHORIZED" } }), "guest-id", login)).toBe(0);
    expect(await claimGuestOrders(async () => { throw new Error("red"); }, "guest-id", login)).toBe(0);
    expect(await claimGuestOrders(async () => ({ data: "x", error: null }), "guest-id", login)).toBe(0);
  });
});
