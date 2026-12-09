"use client";
import { useEffect, useRef } from "react";
import { Button, ErrorState } from "@/components/ui/primitives";

// Un corte pasajero del servidor (p. ej. el límite de CPU del Worker en la demo, PEN-061) deja el stream a medias y cae aquí.
// Se reintenta UNA vez sola, pidiendo de nuevo los datos (`retry`, no `reset`, que solo vuelve a dibujar). Si vuelve a fallar
// dentro de la ventana, el error queda en pantalla con su botón: nada de bucles ni de esconder el fallo.
const AUTO_RETRY_KEY = "onza:auto-retry";
const AUTO_RETRY_WINDOW_MS = 20_000;

function claimAutoRetry(): boolean {
  try {
    const last = Number(sessionStorage.getItem(AUTO_RETRY_KEY) ?? 0);
    if (Date.now() - last < AUTO_RETRY_WINDOW_MS) return false;
    sessionStorage.setItem(AUTO_RETRY_KEY, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}

export default function Error({ retry }: { retry: () => void }) {
  // `retry` cambia de identidad entre renders: se lee de una ref para que el temporizador no se cancele y vuelva a armar.
  // El reintento se reclama al dispararse, no al montar, así un montaje doble (StrictMode) no lo gasta sin usarlo.
  const retryRef = useRef(retry);
  useEffect(() => {
    retryRef.current = retry;
  }, [retry]);
  useEffect(() => {
    const timer = setTimeout(() => {
      if (claimAutoRetry()) retryRef.current();
    }, 600);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="page">
      <ErrorState message="No pudimos cargar esta pantalla. Tus pedidos confirmados siguen en el servidor.">
        <Button onClick={retry}>Volver a cargar</Button>
      </ErrorState>
    </div>
  );
}
