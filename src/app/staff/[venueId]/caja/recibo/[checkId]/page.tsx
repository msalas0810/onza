import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { EmptyState } from "@/components/ui/primitives";
import { serverDb } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.generated";
import { formatCrc, formatDate } from "@/lib/format";
import { PrintButton } from "@/features/pos/components/print-button";
import { METHOD_LABEL, type PosBoard, type PosCheck } from "@/features/pos/types";
import styles from "@/features/pos/components/pos.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Recibo · Onza" };

/**
 * Recibo de la cuenta para impresora térmica de 80 mm (impresión del navegador). NO es un comprobante electrónico de Hacienda:
 * la facturación electrónica depende de un proveedor fiscal aún no integrado (ONZA_EXTERNAL_DEPENDENCIES.md).
 */
export default async function Page({ params }: { params: Promise<{ venueId: string; checkId: string }> }) {
  const { venueId, checkId } = await params;
  const db = (await serverDb()) as SupabaseClient<Database>;
  const { data: auth } = await db.auth.getUser();
  if (!auth.user || auth.user.is_anonymous) redirect(`/equipo/acceso?next=${encodeURIComponent(`/staff/${venueId}/caja`)}`);
  const [c, b] = await Promise.all([db.rpc("pos_check_get", { input: { checkId } }), db.rpc("pos_board", { input: { venueId } })]);
  if (c.error || b.error) return <div className="page narrow"><EmptyState title="No encontramos esa cuenta">Revisá que sea de este local.</EmptyState></div>;
  const check = c.data as unknown as PosCheck;
  const board = b.data as unknown as PosBoard;
  if (check.venueId !== venueId) return <div className="page narrow"><EmptyState title="No encontramos esa cuenta">Revisá que sea de este local.</EmptyState></div>;
  return (
    <main className="page">
      <div className={styles.noPrint}><PrintButton /></div>
      <article className={styles.receipt} aria-label={`Recibo de la cuenta ${check.number}`}>
        <h1 style={{ fontSize: "1.1rem", textAlign: "center" }}>{board.venue.name}</h1>
        <p style={{ textAlign: "center" }}>Cuenta #{check.number} · {formatDate(check.closedAt ?? check.openedAt)}<br />{check.spotLabel ?? check.name ?? ""}</p>
        <table>
          <tbody>
            {check.lines.filter((l) => l.status === "active").map((l) => (
              <tr key={l.id}><td>{l.quantity}× {l.name}{l.comp ? " (cortesía)" : ""}</td><td>{formatCrc(l.grossMinor - l.discountMinor)}</td></tr>
            ))}
            <tr><td colSpan={2}><hr /></td></tr>
            <tr><td>Subtotal</td><td>{formatCrc(check.subtotalMinor)}</td></tr>
            {check.lineDiscountMinor + check.discountMinor > 0 && <tr><td>Descuentos</td><td>−{formatCrc(check.lineDiscountMinor + check.discountMinor)}</td></tr>}
            {check.serviceMinor > 0 && <tr><td>Servicio {check.serviceRateBp / 100} %</td><td>{formatCrc(check.serviceMinor)}</td></tr>}
            <tr><td><strong>Total</strong></td><td><strong>{formatCrc(check.totalMinor)}</strong></td></tr>
            <tr><td>IVA incluido</td><td>{formatCrc(check.taxMinor)}</td></tr>
            {check.tenders.filter((t) => t.status === "captured").map((t) => (
              <tr key={t.id}><td>{METHOD_LABEL[t.method]}{t.changeMinor ? ` (vuelto ${formatCrc(t.changeMinor)})` : ""}</td><td>{formatCrc(t.amountMinor)}</td></tr>
            ))}
            {check.tipMinor > 0 && <tr><td>Propina</td><td>{formatCrc(check.tipMinor)}</td></tr>}
            {check.dueMinor > 0 && check.status === "open" && <tr><td>Saldo</td><td>{formatCrc(check.dueMinor)}</td></tr>}
          </tbody>
        </table>
        {board.settings.receipt_footer && <p style={{ textAlign: "center" }}>{board.settings.receipt_footer}</p>}
        <p style={{ textAlign: "center", fontSize: "0.8rem" }}>Documento interno. No es comprobante electrónico.</p>
      </article>
    </main>
  );
}
