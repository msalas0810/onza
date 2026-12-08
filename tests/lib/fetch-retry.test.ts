import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchWithRetry } from "@/lib/fetch-retry";

const reply = (status: number) => new Response("{}", { status });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("fetchWithRetry", () => {
  it("repite una lectura cortada por el Worker y devuelve la buena", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockResolvedValueOnce(reply(503)).mockResolvedValueOnce(reply(200));
    vi.stubGlobal("fetch", fetchMock);
    const pending = fetchWithRetry("/api/orders");
    await vi.runAllTimersAsync();
    expect((await pending).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("no repite respuestas que no son transitorias", async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(403));
    vi.stubGlobal("fetch", fetchMock);
    expect((await fetchWithRetry("/api/orders")).status).toBe(403);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("se rinde después de tres intentos y devuelve el último 503", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockResolvedValue(reply(503));
    vi.stubGlobal("fetch", fetchMock);
    const pending = fetchWithRetry("/api/summary");
    await vi.runAllTimersAsync();
    expect((await pending).status).toBe(503);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("siempre pide con GET", async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(200));
    vi.stubGlobal("fetch", fetchMock);
    await fetchWithRetry("/api/orders", { method: "POST" });
    expect(fetchMock.mock.calls[0][1].method).toBe("GET");
  });
});
