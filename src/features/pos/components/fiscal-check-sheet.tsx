"use client";
import { useEffect, useState } from "react";
import { Button, Notice, SelectField, StatusBadge, TextField } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/sheet";
import { posCommand } from "../client";
import { DOC_LABEL, DOC_STATUS, type FiscalDoc } from "./fiscal-panel";

type Readiness = { checkId: string; mode: "off" | "external" | "onza"; checkStatus: string; missingCabys: { productId: string; name: string }[]; existing: FiscalDoc | null; ready: boolean };

/** Comprobante de una cuenta pagada: emitir tiquete o factura (modo Onza) o registrar el número del sistema externo. Nunca duplica: una cuenta, un comprobante activo. */
export function FiscalCheckSheet({ open, checkId, checkNumber, onClose }: { open: boolean; checkId: string; checkNumber: number; onClose: () => void }) {
  const [info, setInfo] = useState<Readiness | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [type, setType] = useState<"tiquete" | "factura">("tiquete");
  const [rc, setRc] = useState({ idType: "01", id: "", name: "", email: "" });
  const [ref, setRef] = useState("");
  const [loadedFor, setLoadedFor] = useState<string | null>(null);

  useEffect(() => {
    if (!open || loadedFor === checkId) return;
    let live = true;
    void posCommand<Readiness>({ command: "fiscal_readiness", checkId }).then((r) => {
      if (!live) return;
      setLoadedFor(checkId);
      if (r.ok) { setInfo(r.result); setError(null); } else setError(r.message);
    });
    return () => { live = false; };
  }, [open, checkId, loadedFor]);

  const finish = (r: { ok: true; result: FiscalDoc } | { ok: false; message: string }) => {
    setBusy(false);
    if (!r.ok) return setError(r.message);
    setError(null);
    setInfo((i) => (i ? { ...i, existing: r.result } : i));
  };
  const issue = async () => {
    setBusy(true);
    finish(await posCommand<FiscalDoc>({ command: "fiscal_issue", checkId, docType: type, ...(type === "factura" ? { receiver: { idType: rc.idType, id: rc.id.replace(/\D/g, ""), name: rc.name.trim(), ...(rc.email.trim() ? { email: rc.email.trim() } : {}) } } : {}) }));
  };
  const external = async () => {
    setBusy(true);
    finish(await posCommand<FiscalDoc>({ command: "fiscal_mark_external", checkId, reference: ref.trim() }));
  };

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()} cancel="Cerrar" title={`Comprobante · cuenta #${checkNumber}`}
      description="Un comprobante por cuenta. Si ya existe, no se crea otro.">
      <div className="stack">
        {error && <div aria-live="polite"><Notice tone="danger" title="No se pudo">{error}</Notice></div>}
        {!info && !error && <p className="muted">Cargando…</p>}
        {info?.existing && (
          <div className="stack">
            <p><StatusBadge tone={DOC_STATUS[info.existing.status][0]}>{DOC_STATUS[info.existing.status][1]}</StatusBadge> {DOC_LABEL[info.existing.docType]} {info.existing.consecutive ?? info.existing.externalRef ?? ""}</p>
            {info.existing.docType !== "external" && <p className="muted t-label">{info.existing.submitBlockedReason}</p>}
          </div>
        )}
        {info && !info.existing && info.mode === "off" && <p className="muted">La facturación electrónica está desactivada. Gerencia puede activarla en Caja → Facturación.</p>}
        {info && !info.existing && info.mode === "external" && (
          <div className="stack">
            <TextField label="Número del comprobante externo" value={ref} maxLength={60} onChange={(e) => setRef(e.target.value)} hint="El que emitió el otro sistema. Nunca un número de tarjeta." />
            <Button loading={busy} disabled={!ref.trim()} onClick={external}>Registrar número</Button>
          </div>
        )}
        {info && !info.existing && info.mode === "onza" && (
          <div className="stack">
            {info.missingCabys.length > 0 && <Notice tone="warning" title="Faltan códigos CABYS">{info.missingCabys.map((m) => m.name).join(", ")}. Completalos en Caja → Productos de caja.</Notice>}
            <SelectField label="Tipo" value={type} onChange={(e) => setType(e.target.value as typeof type)}>
              <option value="tiquete">Tiquete electrónico (sin datos del cliente)</option><option value="factura">Factura electrónica (con datos del cliente)</option>
            </SelectField>
            {type === "factura" && (
              <>
                <SelectField label="Tipo de identificación" value={rc.idType} onChange={(e) => setRc({ ...rc, idType: e.target.value })}>
                  <option value="01">Cédula física</option><option value="02">Cédula jurídica</option><option value="03">DIMEX</option><option value="04">NITE</option>
                </SelectField>
                <TextField label="Identificación" inputMode="numeric" maxLength={12} value={rc.id} onChange={(e) => setRc({ ...rc, id: e.target.value })} />
                <TextField label="Nombre" maxLength={100} value={rc.name} onChange={(e) => setRc({ ...rc, name: e.target.value })} />
                <TextField label="Correo (opcional)" type="email" maxLength={120} value={rc.email} onChange={(e) => setRc({ ...rc, email: e.target.value })} />
              </>
            )}
            <Button loading={busy} disabled={info.missingCabys.length > 0 || info.checkStatus !== "paid"} onClick={issue}>Emitir {type === "factura" ? "factura" : "tiquete"}</Button>
            <p className="muted t-label">Queda pendiente de firma: Onza aún no envía comprobantes a Hacienda.</p>
          </div>
        )}
      </div>
    </Sheet>
  );
}
