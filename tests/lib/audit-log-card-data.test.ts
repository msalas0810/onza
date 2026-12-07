import { readdirSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { auditFields, logEvent } from "@/lib/audit-log";

// Datos de tarjeta fuera del backend y de los registros (docs/pagos-bac.md, «Para cobrar de verdad hace falta»).
const PAN = "4111111111111111";
const card = { cardNumber: PAN, pan: PAN, cvv: "123", cvc: "123", expiry: "12/29", exp_month: "12", exp_year: "2029" };

afterEach(() => vi.restoreAllMocks());

describe("datos de tarjeta", () => {
  it("el registro de auditoría nunca escribe número, CVV ni vencimiento aunque lleguen en el cuerpo", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const body = { action: "pay", venueId: "20000000-0000-4000-8000-000000000001", ...card };
    logEvent({ event: "command", requestId: "id-1", status: 200, ...auditFields(body), ...(card as object) });
    const line = String(log.mock.calls[0][0]);
    expect(line).not.toMatch(/4111|cvv|cvc|expiry|exp_|12\/29|pan|card/i);
    expect(JSON.parse(line)).toMatchObject({ action: "pay", venueId: body.venueId });
  });

  it("ninguna migración crea columnas para guardar datos de tarjeta", () => {
    const columns = /\b(card_number|pan|cvv|cvc|card_expiry|expiry_month|expiry_year|exp_month|exp_year)\s+(text|varchar|char|int|integer|bigint|numeric|bytea)\b/i;
    const offenders = readdirSync("supabase/migrations")
      .filter((f) => f.endsWith(".sql"))
      .filter((f) => columns.test(readFileSync(`supabase/migrations/${f}`, "utf8")));
    expect(offenders).toEqual([]);
  });
});
