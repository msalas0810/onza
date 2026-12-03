import { afterEach, describe, expect, it, vi } from "vitest";
import { newId } from "../../src/lib/new-id";

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("identificadores del navegador", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("usa un UUID v4", () => expect(newId()).toMatch(V4));

  it("sin contexto seguro (http en la red local) sigue generando UUID v4 distintos", () => {
    const real = globalThis.crypto;
    vi.stubGlobal("crypto", { getRandomValues: real.getRandomValues.bind(real) });
    const ids = Array.from({ length: 200 }, () => newId());
    for (const id of ids) expect(id).toMatch(V4);
    expect(new Set(ids).size).toBe(200);
  });
});
