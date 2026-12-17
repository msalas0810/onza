import { describe, expect, it } from "vitest";
import { periodDays } from "@/features/platform/components/day-bars";

describe("periodDays", () => {
  it("lista los días del período terminando en el último, del más viejo al más nuevo", () => {
    expect(periodDays(3, "2026-12-16")).toEqual(["2026-12-14", "2026-12-15", "2026-12-16"]);
  });

  it("cruza el cambio de mes y de año sin saltar días", () => {
    expect(periodDays(3, "2027-01-01")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
  });

  it("sin fecha final usa hoy en Costa Rica, no la fecha UTC", () => {
    // 2026-12-17 02:00 UTC es todavía el 16 en Costa Rica (UTC-6).
    expect(periodDays(1, undefined, new Date("2026-12-17T02:00:00Z"))).toEqual(["2026-12-16"]);
  });
});
