import { describe, expect, it } from "vitest";
import { staffEntryTarget, workingBars } from "@/features/team/staff-entry";

const a = "3904984d-1d0e-4d04-8286-c05d9984c36a";
const b = "20000000-0000-4000-8000-000000000004";

describe("entrada del equipo", () => {
  it("solo cuenta Empleado y Administrador como lugares de trabajo", () => {
    const rows = [
      { venue_id: a, role: "bartender" },
      { venue_id: b, role: "onza" },
      { venue_id: "c", role: "admin" },
    ];
    expect(workingBars(rows).map((r) => r.venue_id)).toEqual([a, "c"]);
    expect(workingBars(null)).toEqual([]);
  });

  it("una barra: va directo a la barra, también si además administra", () => {
    expect(staffEntryTarget([{ venue_id: a, role: "bartender" }])).toBe(`/staff/${a}`);
    expect(staffEntryTarget([{ venue_id: a, role: "admin" }])).toBe(`/staff/${a}`);
    expect(staffEntryTarget([{ venue_id: a, role: "admin" }, { venue_id: b, role: "onza" }])).toBe(`/staff/${a}`);
  });

  it("por la puerta de administración, un administrador con un local va a Administración", () => {
    expect(staffEntryTarget([{ venue_id: a, role: "admin" }], "admin")).toBe(`/admin/${a}`);
    expect(staffEntryTarget([{ venue_id: a, role: "bartender" }], "admin")).toBe(`/staff/${a}`);
  });

  it("varias barras o ninguna: selector", () => {
    expect(staffEntryTarget([{ venue_id: a, role: "bartender" }, { venue_id: b, role: "admin" }])).toBe("/equipo/locales");
    expect(staffEntryTarget([])).toBe("/equipo/locales");
    expect(staffEntryTarget([{ venue_id: a, role: "onza" }])).toBe("/equipo/locales");
  });
});
