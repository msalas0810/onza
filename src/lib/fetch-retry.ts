// Lecturas (GET) del navegador con reintento corto ante un fallo transitorio del servidor (502, 503, 504).
// En el plan gratuito de Workers, Cloudflare corta a veces una solicitud por CPU («Worker exceeded resource limits», 503):
// repetir la misma lectura casi siempre funciona. Solo para GET: un comando nunca se repite a ciegas.
const TRANSIENT = new Set([502, 503, 504]);
const DELAYS_MS = [400, 1200];

export async function fetchWithRetry(url: string, init: RequestInit = {}): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, { ...init, method: "GET" });
    if (!TRANSIENT.has(response.status) || attempt >= DELAYS_MS.length) return response;
    await wait(DELAYS_MS[attempt], init.signal ?? undefined);
  }
}

function wait(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(done, ms);
    function done() {
      signal?.removeEventListener("abort", abort);
      resolve();
    }
    function abort() {
      clearTimeout(timer);
      reject(signal?.reason);
    }
    signal?.addEventListener("abort", abort, { once: true });
  });
}
