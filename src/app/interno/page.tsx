import { notFound } from "next/navigation";
import { DemoLogin } from "@/features/demo/components/demo-login";
import { configuredDemoRoles, demoEnabled } from "@/features/demo/server/demo-accounts";

export const dynamic = "force-dynamic";
export const metadata = { title: "Herramientas internas", robots: { index: false, follow: false } };

/**
 * Entrada de testers del sandbox: los cuatro roles con un clic, protegidos por el código de tester. No está enlazada desde ninguna
 * pantalla pública y fuera del sandbox no existe (404). La experiencia del cliente es la definitiva y no menciona nada de esto.
 */
export default function Page() {
  if (!demoEnabled()) notFound();
  return (
    <div className="page">
      <main className="stack">
        <h1>Herramientas internas</h1>
        <p className="muted">Entrá con una cuenta de prueba para revisar cada rol. Pide el código de tester.</p>
        <DemoLogin title="Cuentas de prueba" roles={configuredDemoRoles()} />
      </main>
    </div>
  );
}
