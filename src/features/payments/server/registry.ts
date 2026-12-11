import "server-only";
import type { OperationContext, Money, PaymentProvider, ProviderKind, ProviderResult } from "../contracts/payment-provider";
import { BacPaymentProvider } from "./provider";

/**
 * Estado de cada pasarela. Ninguna integración real está habilitada: no hay manual técnico, contrato de afiliación ni
 * certificación disponibles en el repositorio. Las capacidades listadas son las que Onza necesitaría, no promesas del
 * proveedor; ver ONZA_INTEGRATIONS_DIRECTORY.md y ONZA_EXTERNAL_DEPENDENCIES.md.
 */
export type ProviderStatus = {
  kind: ProviderKind;
  name: string;
  status: "simulated" | "blocked";
  /** Qué falta para habilitarla. */
  blockedBy: string[];
  /** Capacidades que Onza usaría (autorizar, capturar, anular, devolver, consultar estado). Ninguna verificada con el proveedor. */
  verifiedCapabilities: string[];
};

export const PAYMENT_PROVIDERS: readonly ProviderStatus[] = [
  { kind: "mock", name: "Simulador de Onza", status: "simulated", blockedBy: [], verifiedCapabilities: [] },
  {
    kind: "bac", name: "BAC Credomatic", status: "blocked",
    blockedBy: ["Manual técnico de la pasarela asignada", "Contrato de afiliación por negocio", "Credenciales de pruebas", "Certificación del proveedor"],
    verifiedCapabilities: [],
  },
  {
    kind: "omvo_pay", name: "Omvo Pay", status: "blocked",
    blockedBy: ["Documentación oficial de la API", "Contrato comercial", "Credenciales de pruebas"],
    verifiedCapabilities: [],
  },
  {
    kind: "powertranz", name: "PowerTranz", status: "blocked",
    blockedBy: ["Documentación oficial de la API para el adquirente en Costa Rica", "Contrato con el adquirente", "Credenciales de pruebas", "Certificación"],
    verifiedCapabilities: [],
  },
];

/** Adaptador que falla siempre como no configurado. No contiene endpoints, firmas ni formatos inventados. */
class UnconfiguredProvider implements PaymentProvider {
  constructor(readonly kind: ProviderKind) {}
  private unavailable(): Promise<ProviderResult> {
    return Promise.reject(new Error("PROVIDER_NOT_CONFIGURED"));
  }
  authorize(_input: OperationContext & { amount: Money }) { void _input; return this.unavailable(); }
  capture(_input: OperationContext & { reference: string; amount: Money }) { void _input; return this.unavailable(); }
  voidAuthorization(_input: OperationContext & { reference: string }) { void _input; return this.unavailable(); }
  refund(_input: OperationContext & { reference: string; amount: Money }) { void _input; return this.unavailable(); }
  getStatus(_input: { merchantConfigRef: string; operationId: string; idempotencyKey: string; reference?: string }) { void _input; return this.unavailable(); }
}

/**
 * Devuelve el adaptador de una pasarela real. Todas fallan con PROVIDER_NOT_CONFIGURED; el cobro simulado no pasa por aquí
 * (vive en onza_command con PAYMENT_PROVIDER=mock). Habilitar una pasarela exige un cambio de código revisado, no una variable.
 */
export function realPaymentProvider(kind: Exclude<ProviderKind, "mock">): PaymentProvider {
  return kind === "bac" ? new BacPaymentProvider() : new UnconfiguredProvider(kind);
}
