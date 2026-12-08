import { describe, expect, it } from "vitest";
import {
  formatCrc,
  formatDate,
  formatDay,
  formatNumber,
  formatPercentBps,
  formatClock,
} from "@/lib/format";

// Intl separa miles con espacio fino (U+00A0/U+202F según el motor): se normaliza para comparar.
const plain = (s: string) => s.replace(/[  ]/g, " ");

describe("format", () => {
  it("colones desde unidades menores, redondeados y con el signo antes del símbolo", () => {
    expect(plain(formatCrc(450_000))).toBe("₡4 500");
    expect(plain(formatCrc(450_049))).toBe("₡4 500");
    expect(plain(formatCrc(-120_000))).toBe("-₡1 200");
  });

  it("números y porcentajes desde puntos básicos", () => {
    expect(plain(formatNumber(12_345))).toBe("12 345");
    expect(formatPercentBps(1250)).toBe("12,5 %");
    expect(formatPercentBps(null)).toBe("—");
  });

  it("fechas siempre en hora de Costa Rica, aunque el servidor corra en UTC", () => {
    // 2026-12-09 03:15 UTC = 2026-12-08 21:15 en Costa Rica (UTC-6).
    const iso = "2026-12-09T03:15:00Z";
    expect(formatClock(iso)).toBe("9:15 p.m.");
    expect(formatDay(iso)).toBe("8/12/26");
    expect(plain(formatDate(iso))).toMatch(/^8\/12\/26,? 9:15/);
    expect(formatDate(null)).toBe("—");
  });
});
