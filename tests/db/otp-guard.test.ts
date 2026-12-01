import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { database } from "./helpers";
import { owner } from "./platform-helpers";

type Db = Awaited<ReturnType<typeof database>>;
let db: Db;
const IP = "a".repeat(32);
const guard = async (phone: string, kind: string, ip = IP) => (await owner<{ r: string }>(db, "select public.otp_guard($1,$2,$3) as r", [phone, ip, kind]))[0].r;
const age = (seconds: number) => owner(db, `update private.otp_requests set created_at=created_at-interval '${seconds} seconds'`);

beforeEach(async () => { db = await database(); });
afterEach(async () => db.close());

describe("SMS: límites contra abuso (050)", () => {
  it("valida el número y la entrada", async () => {
    expect(await guard("88887777", "send")).toBe("INVALID_PHONE");
    expect(await guard("+50688", "send")).toBe("INVALID_PHONE");
    expect(await guard("+50688887777", "send", "corto")).toBe("INVALID_INPUT");
    expect(await guard("+50688887777", "otra")).toBe("INVALID_INPUT");
  });

  it("exige 60 s entre códigos y como mucho 3 por número cada 10 minutos", async () => {
    expect(await guard("+50688887777", "send")).toBe("OK");
    expect(await guard("+50688887777", "send")).toBe("RESEND_TOO_SOON");
    await age(61);
    expect(await guard("+50688887777", "send")).toBe("OK");
    await age(61);
    expect(await guard("+50688887777", "send")).toBe("OK");
    await age(61);
    expect(await guard("+50688887777", "send")).toBe("RATE_LIMITED");
    await age(600);
    expect(await guard("+50688887777", "send")).toBe("OK");
  });

  it("una misma IP no puede pedir más de 20 códigos por hora, aunque cambie de número", async () => {
    for (let i = 0; i < 20; i++) expect(await guard(`+5068800${String(i).padStart(4, "0")}`, "send")).toBe("OK");
    expect(await guard("+50688009999", "send")).toBe("RATE_LIMITED");
    expect(await guard("+50688009999", "send", "b".repeat(32))).toBe("OK");
  });

  it("tras 5 códigos fallidos en 10 minutos el número queda bloqueado para verificar", async () => {
    for (let i = 0; i < 5; i++) {
      expect(await guard("+14155550100", "verify_check")).toBe("OK");
      await guard("+14155550100", "verify_fail");
    }
    expect(await guard("+14155550100", "verify_check")).toBe("TOO_MANY_ATTEMPTS");
    await age(601);
    expect(await guard("+14155550100", "verify_check")).toBe("OK");
  });

  it("acepta números internacionales y nadie de la aplicación puede llamarla ni leer los registros", async () => {
    expect(await guard("+14155550100", "send")).toBe("OK");
    await db.exec("set role authenticated");
    await expect(db.query("select public.otp_guard('+50688887777',$1,'send')", [IP])).rejects.toThrow(/permission denied/);
    await expect(db.query("select * from private.otp_requests")).rejects.toThrow(/permission denied/);
  });
});
