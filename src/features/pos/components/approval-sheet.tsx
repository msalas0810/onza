"use client";
import { useState } from "react";
import { Sheet } from "@/components/ui/sheet";
import { Button, Notice, SelectField, TextField } from "@/components/ui/primitives";

/**
 * Autorización de gerencia en un terminal compartido: quien autoriza elige su nombre y escribe su PIN. El PIN viaja una sola
 * vez al servidor dentro del comando y nunca se guarda en el navegador.
 */
export function ApprovalSheet({
  open,
  action,
  staff,
  error,
  onCancel,
  onApprove,
}: {
  open: boolean;
  action: string;
  staff: { id: string; name: string; hasPin: boolean }[];
  error: string | null;
  onCancel: () => void;
  onApprove: (approval: { userId: string; pin: string }) => Promise<void>;
}) {
  const withPin = staff.filter((s) => s.hasPin);
  const [userId, setUserId] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const chosen = userId || withPin[0]?.id || "";
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setPin("");
          onCancel();
        }
      }}
      title="Autorización de gerencia"
      description={action}
      cancel="Cancelar"
      actions={
        <Button
          block
          loading={busy}
          disabled={!chosen || !/^\d{4,8}$/.test(pin)}
          onClick={async () => {
            setBusy(true);
            await onApprove({ userId: chosen, pin });
            setBusy(false);
            setPin("");
          }}
        >
          Autorizar
        </Button>
      }
    >
      <div className="stack">
        {error && <Notice tone="danger" title="No se autorizó">{error}</Notice>}
        {withPin.length === 0 ? (
          <Notice tone="warning" title="Nadie tiene PIN">
            Una persona de gerencia debe crear su PIN en «Mi PIN» o hacer la acción con su propia sesión.
          </Notice>
        ) : (
          <>
            <SelectField label="Quién autoriza" value={chosen} onChange={(e) => setUserId(e.target.value)}>
              {withPin.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </SelectField>
            <TextField
              label="PIN"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={8}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
              hint="Entre 4 y 8 cifras. Cinco intentos fallidos lo bloquean 15 minutos."
            />
          </>
        )}
      </div>
    </Sheet>
  );
}
