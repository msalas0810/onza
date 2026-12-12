"use client";
import { useEffect, useSyncExternalStore } from "react";
import { CloudOff, RefreshCw } from "lucide-react";
import { Button, Notice } from "@/components/ui/primitives";
import { useOnline } from "@/lib/use-online";
import { discardOffline, getOfflineSnapshot, getServerOfflineSnapshot, retryOffline, startOfflineSync, subscribeOffline, syncNow } from "../offline/runtime";

const LABEL: Record<string, string> = { check_open: "Abrir cuenta", check_add: "Agregar productos", check_send: "Enviar a cocina", check_update: "Editar cuenta", check_pay: "Cobro en efectivo" };

/** Estado de la conexión de la caja: lo pendiente de enviar, los conflictos (con Reintentar y Descartar) y el aviso de que no se
 *  simulan pagos bancarios sin internet. Si todo está en orden y hay conexión, no ocupa lugar. */
export function OfflineBar() {
  const online = useOnline();
  const s = useSyncExternalStore(subscribeOffline, getOfflineSnapshot, getServerOfflineSnapshot);
  useEffect(() => { startOfflineSync(); }, []);
  if (online && !s.pending && !s.conflicts) return null;
  return (
    <div className="stack" role="status" aria-live="polite">
      {!online && (
        <Notice tone="warning" title="Sin conexión">
          <span className="row"><CloudOff size={16} aria-hidden="true" /> Podés seguir tomando pedidos y cobrando en efectivo: queda guardado en este dispositivo y se envía solo al volver la señal. Tarjeta, SINPE y transferencia necesitan conexión.</span>
        </Notice>
      )}
      {s.pending > 0 && (
        <Notice tone="neutral" title={`${s.pending} ${s.pending === 1 ? "movimiento pendiente" : "movimientos pendientes"} de enviar`}
          action={<Button size="sm" variant="secondary" loading={s.syncing} disabled={!online} onClick={() => void syncNow()}><RefreshCw size={14} aria-hidden="true" /> Enviar ahora</Button>}>
          Se envían en el orden en que se hicieron. Nada se cobra dos veces: cada movimiento lleva su clave única.
        </Notice>
      )}
      {s.entries.filter((e) => e.status === "conflict").map((e) => (
        <Notice key={e.id} tone="danger" title={`${LABEL[String(e.body.command)] ?? "Movimiento"} no se pudo enviar`}
          action={<span className="row"><Button size="sm" variant="secondary" onClick={() => void retryOffline(e.id)}>Reintentar</Button><Button size="sm" variant="quiet" onClick={() => void discardOffline(e.id)}>Descartar</Button></span>}>
          {e.message ?? "El servidor lo rechazó."} Revisalo con la cuenta abierta y reintentá, o descartalo para deshacerlo.
        </Notice>
      ))}
    </div>
  );
}
