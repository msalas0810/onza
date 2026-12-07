import Link from "next/link";
import { Gift } from "lucide-react";
import { buttonClass } from "@/components/ui/primitives";

/** Invitación discreta para el invitado: registrarse es opcional y suma puntos. Al volver, el pedido sigue siendo suyo. */
export function JoinRewards({ next }: { next: string }) {
  return (
    <div className="panel stack tight" style={{ textAlign: "left" }}>
      <p className="row" style={{ gap: 8, margin: 0 }}>
        <Gift size={20} aria-hidden="true" />
        <strong>Crea tu cuenta y acumula puntos con tus compras</strong>
      </p>
      <p className="muted t-label" style={{ margin: 0 }}>
        Tu pedido y tu historial pasan a tu cuenta.
      </p>
      <Link
        className={buttonClass({ variant: "secondary", size: "sm" })}
        href={`/acceso?modo=crear&next=${encodeURIComponent(next)}`}
      >
        Crear cuenta
      </Link>
    </div>
  );
}
