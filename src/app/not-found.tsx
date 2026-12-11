import Link from "next/link";
import { buttonClass } from "@/components/ui/primitives";
export default function NotFound() {
  return (
    <div className="page">
      <div className="state">
        <p className="eyebrow">Error 404</p>
        <h1 className="t-title title-dot">Acá no hay nada</h1>
        <p>El enlace no existe o ya no está disponible. Volvé a explorar los locales.</p>
        <Link className={buttonClass()} href="/">
          Explorar locales
        </Link>
      </div>
    </div>
  );
}
