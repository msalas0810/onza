// Señal de cambios SOLO para verificación local. Habla lo mínimo del protocolo de Supabase Realtime (v2) que usa la app:
// unirse a un canal, latidos y avisos `postgres_changes`. No manda filas ni aplica filtros o RLS: la app, al recibir el aviso,
// vuelve a consultar por la API, que es la que decide qué puede ver. El Realtime real se prueba contra Supabase.
import { WebSocketServer } from "ws";

const PATH = "/realtime/v1/websocket";

export function attachRealtime(server) {
  const wss = new WebSocketServer({ noServer: true });
  /** socket → Map(topic → ids de las suscripciones) */
  const subscriptions = new Map();
  let nextId = 1;
  let down = false;

  server.on("upgrade", (req, socket, head) => {
    if (down || !req.url.startsWith(PATH)) return socket.destroy();
    wss.handleUpgrade(req, socket, head, (client) => wss.emit("connection", client));
  });

  wss.on("connection", (client) => {
    subscriptions.set(client, new Map());
    client.on("close", () => subscriptions.delete(client));
    client.on("message", (data, isBinary) => {
      if (isBinary) return;
      let message;
      try {
        message = JSON.parse(data.toString());
      } catch {
        return;
      }
      const [joinRef, ref, topic, event, payload] = message;
      const reply = (response = {}) => client.send(JSON.stringify([joinRef, ref, topic, "phx_reply", { status: "ok", response }]));
      if (event === "phx_join") {
        const wanted = payload?.config?.postgres_changes ?? [];
        const bound = wanted.map((entry) => ({ ...entry, id: nextId++ }));
        subscriptions.get(client).set(topic, bound.map((entry) => entry.id));
        return reply({ postgres_changes: bound });
      }
      if (event === "phx_leave") subscriptions.get(client)?.delete(topic);
      if (event === "heartbeat" || event === "phx_leave") reply();
    });
  });

  return {
    /** Avisa a todos los canales que algo cambió en los pedidos. */
    notify() {
      for (const [client, topics] of subscriptions)
        for (const [topic, ids] of topics)
          if (ids.length)
            client.send(
              JSON.stringify([
                null,
                null,
                topic,
                "postgres_changes",
                { ids, data: { type: "UPDATE", schema: "public", table: "orders", commit_timestamp: new Date().toISOString(), columns: [], record: {}, old_record: {}, errors: null } },
              ]),
            );
    },
    /** Corta el canal (y rechaza reconexiones) para ensayar una caída; `false` lo restablece. */
    setDown(value) {
      down = value;
      if (down) for (const client of subscriptions.keys()) client.terminate();
    },
    close() {
      for (const client of subscriptions.keys()) client.terminate();
      wss.close();
    },
  };
}
