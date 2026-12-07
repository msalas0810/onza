"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { UserRound } from "lucide-react";
import { browserDb } from "@/lib/supabase/browser";
import { Button } from "@/components/ui/primitives";

/**
 * «Entrar como invitado»: una sesión anónima de Supabase, sin datos personales. Sirve para explorar, armar el carrito, pedir y
 * seguir el pedido; no da premios, juego ni amigos (eso es de las cuentas identificadas) y no abre ninguna función de gestión.
 * La mayoría de edad y las condiciones se confirman al pedir, y la base lo exige en cada pedido.
 */
export function GuestEntry({ next }: { next: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function enter() {
    setBusy(true);
    setError("");
    try {
      const db = browserDb();
      const { data } = await db.auth.getUser();
      if (!data.user) {
        const { error: failure } = await db.auth.signInAnonymously();
        if (failure) throw failure;
      }
      router.replace(next);
      router.refresh();
    } catch {
      setError("No pudimos abrir tu sesión como invitado. Intentá de nuevo en un momento.");
      setBusy(false);
    }
  }

  return (
    <div className="stack tight guest-entry">
      <Button type="button" variant="quiet" block loading={busy} onClick={enter} aria-describedby="guest-hint">
        <UserRound size={20} aria-hidden="true" />
        Continuar como invitado
      </Button>
      <p className="guest-hint" id="guest-hint">
        Pedís y retirás igual. Sin puntos; podés crear la cuenta después y tus pedidos te acompañan.
      </p>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
