import { describe, it, expect } from "vitest";
import { teamCommandSchema } from "@/features/team/server/team-service";

const venueId = "20000000-0000-4000-8000-000000000001";
const userId = "10000000-0000-4000-8000-000000000003";

describe("servicio de equipo", () => {
  it("ya no existe el alta con contraseña temporal: `create` no es un comando válido", () => {
    expect(() =>
      teamCommandSchema.parse({ action: "create", venueId, email: "pablo@equipo.demo", name: "Pablo Mora", role: "bartender" }),
    ).toThrow();
  });
  it("solo acepta los dos permisos del local", () => {
    expect(teamCommandSchema.parse({ action: "role", venueId, userId, role: "admin" })).toMatchObject({ role: "admin" });
    for (const role of ["onza", "owner", "dueño"])
      expect(() => teamCommandSchema.parse({ action: "role", venueId, userId, role })).toThrow();
  });
  it("retirar el acceso exige local y persona válidos", () => {
    expect(teamCommandSchema.parse({ action: "revoke", venueId, userId })).toMatchObject({ action: "revoke" });
    expect(() => teamCommandSchema.parse({ action: "revoke", venueId: "x", userId })).toThrow();
  });
});
