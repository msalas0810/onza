import type { QueueStore, QueuedCommand } from "./queue";

/** Almacén de la cola en IndexedDB (un objeto por comando). Solo guarda la intención de la caja: producto, cantidad, cuenta y la clave de
 *  idempotencia. Nunca guarda tarjetas, PIN ni datos bancarios: los cobros encolados son solo de efectivo. */
const DB = "onza-pos-offline";
const STORE = "commands";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
const wrap = <T,>(req: IDBRequest<T>) => new Promise<T>((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });

export function indexedDbStore(): QueueStore {
  const tx = async (mode: IDBTransactionMode) => (await open()).transaction(STORE, mode).objectStore(STORE);
  return {
    async all() { return (await wrap((await tx("readonly")).getAll())) as QueuedCommand[]; },
    async put(entry) { await wrap((await tx("readwrite")).put(entry)); },
    async remove(id) { await wrap((await tx("readwrite")).delete(id)); },
  };
}
