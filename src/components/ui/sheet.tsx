"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useRef, type ReactNode } from "react";

/** Hoja: abajo en móvil, centrada desde 720 px. Base de confirmaciones, formularios cortos y sesión vencida. */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  actions,
  cancel,
  dismissible = true,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  /** Texto del botón que abandona la operación sin guardar («Cancelar»). Va siempre debajo de la acción principal. */
  cancel?: string;
  /** Falso para la sesión vencida: no se cierra con Escape ni tocando fuera. */
  dismissible?: boolean;
}) {
  // Las hojas se abren por estado, sin `Dialog.Trigger`: Radix no sabe a dónde devolver el foco y lo dejaba al inicio de la página.
  const opener = useRef<Element | null>(null);
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => (dismissible || next) && onOpenChange(next)}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="scrim" />
        <Dialog.Content
          className="sheet"
          onOpenAutoFocus={() => {
            opener.current = document.activeElement;
          }}
          onCloseAutoFocus={(e) => {
            const from = opener.current;
            if (from instanceof HTMLElement && from.isConnected) {
              e.preventDefault();
              from.focus();
            }
          }}
          onEscapeKeyDown={(e) => !dismissible && e.preventDefault()}
          onPointerDownOutside={(e) => !dismissible && e.preventDefault()}
          onInteractOutside={(e) => !dismissible && e.preventDefault()}
          aria-describedby={description ? undefined : undefined}
        >
          <div className="grabber" aria-hidden="true" />
          <div className="sheet-head">
            <div className="grow">
              <Dialog.Title asChild>
                <h2>{title}</h2>
              </Dialog.Title>
              {description ? (
                <Dialog.Description asChild>
                  <p className="muted t-label" style={{ marginTop: 4 }}>
                    {description}
                  </p>
                </Dialog.Description>
              ) : (
                <Dialog.Description className="sr-only">
                  {title}
                </Dialog.Description>
              )}
            </div>
            {dismissible && (
              <Dialog.Close asChild>
                <button type="button" className="icon-btn" aria-label="Cerrar">
                  <X size={20} aria-hidden="true" />
                </button>
              </Dialog.Close>
            )}
          </div>
          {children}
          {(actions || cancel) && (
            <div className="actions">
              {actions}
              {cancel && dismissible && (
                <Dialog.Close asChild>
                  <button type="button" className="btn quiet block">{cancel}</button>
                </Dialog.Close>
              )}
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
