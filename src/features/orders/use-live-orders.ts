"use client";
import { useEffect, useState, useCallback } from "react";
import { z } from "zod";
import { browserDb } from "@/lib/supabase/browser";
import { type Order } from "./types";
import { orderSchema } from "./schemas";
import { errorMessage } from "@/lib/errors";
import { fallbackDelay } from "./fallback-delay";
import { fetchWithRetry } from "@/lib/fetch-retry";
export function useLiveOrders({
  venueId,
  orderId,
}: { venueId?: string; orderId?: string } = {}) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [connection, setConnection] = useState("Conectando");
  const [revision, setRevision] = useState(0);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [access, setAccess] = useState<"ok" | "lost" | "password">("ok");
  // Diferencia entre el reloj del servidor y el del dispositivo: los plazos se cuentan con la hora del servidor.
  const [clockOffset, setClockOffset] = useState(0);
  const refresh = useCallback(() => setRevision((n) => n + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    let closed = false;
    let channel:
      ReturnType<ReturnType<typeof browserDb>["channel"]> | undefined;
    let db: ReturnType<typeof browserDb> | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let realtimeConnected = false;
    let fallbackAttempts = 0;
    let inFlight = false;
    let pendingRefetch = false;
    let revoked = false;
    const refetch = async (): Promise<void> => {
      if (closed || document.visibilityState !== "visible") return;
      if (inFlight) {
        pendingRefetch = true;
        return;
      }
      if (!navigator.onLine) {
        setConnection("Sin conexión");
        return;
      }
      inFlight = true;
      try {
        const response = await fetchWithRetry(
          `/api/orders${venueId ? `?venue=${venueId}` : orderId ? `?order=${orderId}` : ""}`,
          { cache: "no-store", signal: controller.signal },
        );
        const json: unknown = await response.json();
        // Sesión vencida o acceso revocado: se retiran los datos privados de la pantalla y se cierra la suscripción
        // (Realtime ya no entregaría eventos: las políticas RLS se evalúan con la membresía vigente).
        if (response.status === 401 || response.status === 403) {
          setOrders([]);
          if (channel && db) void db.removeChannel(channel);
          channel = undefined;
          realtimeConnected = false;
          revoked = true;
        }
        if (response.status === 401) setSessionExpired(true);
        if (response.status === 403)
          setAccess(
            typeof json === "object" &&
              json &&
              "error" in json &&
              json.error === "PASSWORD_CHANGE_REQUIRED"
              ? "password"
              : "lost",
          );
        else if (response.ok) setAccess("ok");
        if (!response.ok)
          throw new Error(
            typeof json === "object" && json && "message" in json
              ? String(json.message)
              : "No pudimos consultar los pedidos.",
          );
        const parsed = z.array(orderSchema).parse(json);
        const serverNow = parsed.find((o) => o.server_now)?.server_now;
        if (serverNow) setClockOffset(Date.parse(serverNow) - Date.now());
        setOrders(parsed);
        setError("");
        if (realtimeConnected) setConnection("Conectado");
      } catch (e) {
        if (!closed)
          setError(
            e instanceof Error && e.name !== "TypeError"
              ? e.message
              : errorMessage(e),
          );
      } finally {
        inFlight = false;
        if (!closed) setLoading(false);
        if (pendingRefetch && !closed) {
          pendingRefetch = false;
          void refetch();
        }
      }
    };
    // Realtime is primary. While it is down, refetch with the page visible: see fallbackDelay. The loop never gives up,
    // because a queue that silently stops updating loses orders; only losing access ends it.
    const fallback = () => {
      if (timer || realtimeConnected || closed || revoked) return;
      timer = setTimeout(() => {
        timer = undefined;
        if (document.visibilityState === "visible" && navigator.onLine) {
          fallbackAttempts++;
          void refetch().finally(fallback);
        }
      }, fallbackDelay(fallbackAttempts));
    };
    const resume = () => {
      if (!navigator.onLine) setConnection("Sin conexión");
      else {
        setConnection("Sincronizando");
        void refetch();
        fallbackAttempts = 0;
        fallback();
      }
    };
    const setup = async () => {
      try {
        db = browserDb();
        const {
          data: { user },
          error,
        } = await db.auth.getUser();
        if (closed) return;
        if (error) throw error;
        if (!user) {
          setLoading(false);
          setConnection("Sin sesión");
          setSessionExpired(true);
          setError(errorMessage(new Error("SESSION_REQUIRED")));
          return;
        }
        await refetch();
        if (closed || revoked) return;
        // El socket debe llevar el token de la sesión antes de unirse: si se une sin él, Realtime evalúa el filtro como anon y
        // lo rechaza («invalid column for filter»), aunque el canal quede «conectado».
        await db.realtime.setAuth();
        if (closed || revoked) return;
        const filter = venueId
          ? `venue_id=eq.${venueId}`
          : orderId
            ? `id=eq.${orderId}`
            : `customer_id=eq.${user.id}`;
        channel = db
          .channel(`orders:${venueId ?? orderId ?? user.id}`)
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "orders", filter },
            () => void refetch(),
          )
          // El canal se confirma antes de que Realtime esté escuchando la base: lo que cambie en el medio no llega como aviso y, con
          // el canal «conectado», tampoco hay consulta periódica. Al confirmarse la escucha se consulta una vez más.
          .on("system", {}, (message: { extension?: string; status?: string }) => {
            if (closed || message.extension !== "postgres_changes") return;
            if (message.status === "ok") void refetch();
            else if (message.status === "error") {
              // El canal sigue unido pero sin avisos de la base: tratarlo como caído para que la consulta periódica tome el relevo.
              realtimeConnected = false;
              setConnection("Reconectando");
              fallback();
            }
          })
          .subscribe((status) => {
            if (closed) return;
            setConnection(
              status === "SUBSCRIBED" ? "Conectado" : "Reconectando",
            );
            realtimeConnected = status === "SUBSCRIBED";
            if (realtimeConnected) {
              if (timer) clearTimeout(timer);
              timer = undefined;
              fallbackAttempts = 0;
              void refetch();
            } else fallback();
          });
      } catch (e) {
        if (!closed) {
          setError(errorMessage(e));
          setLoading(false);
          setConnection("No conectado");
        }
      }
    };
    void setup();
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    window.addEventListener("offline", resume);
    return () => {
      closed = true;
      controller.abort();
      if (timer) clearTimeout(timer);
      if (channel && db) void db.removeChannel(channel);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
      window.removeEventListener("offline", resume);
    };
  }, [venueId, orderId, revision]);
  useEffect(() => {
    // Demo expiry is traffic-driven: wake once at the nearest unclaimed deadline,
    // even when Realtime is healthy and therefore has no polling fallback.
    const deadline = orders
      .filter(
        (o) =>
          ["queued", "ready", "pending_authorization"].includes(o.status) &&
          ["authorized", "authorizing"].includes(o.payment_state) &&
          !o.claim_id &&
          !o.claimed_elsewhere,
      )
      .map((o) => Date.parse(o.deadline) - clockOffset)
      .filter((time) => time > Date.now())
      .sort((a, b) => a - b)[0];
    if (!deadline) return;
    const timer = setTimeout(refresh, deadline - Date.now() + 1000);
    return () => clearTimeout(timer);
  }, [orders, refresh, clockOffset]);
  return {
    orders,
    order: orders.find((order) => order.id === orderId),
    loading,
    error,
    connection,
    refresh,
    sessionExpired,
    access,
    clockOffset,
  };
}
