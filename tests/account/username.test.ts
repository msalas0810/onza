import { describe, expect, it } from "vitest";
import { suggestUsername } from "@/features/account/username";

describe("@usuario sugerido para completar el perfil", () => {
  it("sale del nombre de Google, sin tildes ni espacios", () => {
    expect(suggestUsername("María José Núñez", null)).toBe("maria.jose.nunez");
    expect(suggestUsername("Ana", null)).toBe("ana");
  });
  it("sin nombre, sale del correo", () => {
    expect(suggestUsername("", "sofia.vargas+onza@gmail.com")).toBe("sofia.vargas.onza");
  });
  it("respeta el formato de la base (3–20, letras, números, punto, guion bajo) o no sugiere nada", () => {
    expect(suggestUsername("Jo", null)).toBe("");
    expect(suggestUsername("", null)).toBe("");
    const long = suggestUsername("Nombre Extremadamente Largo De Persona", null);
    expect(long.length).toBeLessThanOrEqual(20);
    expect(long).toMatch(/^[a-z0-9_.]{3,20}$/);
  });
});
