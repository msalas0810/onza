export type PosModifier = { id: string; name: string; group: string; priceDeltaMinor: number };
export type PosLine = {
  id: string; productId: string; name: string; unitPriceMinor: number; modifiers: PosModifier[]; modifiersMinor: number; quantity: number;
  grossMinor: number; discountMinor: number; taxRateBp: number; comp: boolean; compReason: string | null; note: string | null; seat: number | null;
  station: string; status: "active" | "voided"; sentAt: string | null; kdsStatus: string; voidReason: string | null; createdAt: string;
};
export type PosTender = { id: string; method: TenderMethod; amountMinor: number; tipMinor: number; tenderedMinor: number | null; changeMinor: number; reference: string | null; status: "captured" | "voided"; refundedMinor: number; createdAt: string };
export type TenderMethod = "cash" | "card_external" | "sinpe" | "transfer" | "voucher" | "other";
export type PosCheck = {
  id: string; venueId: string; number: number; businessDate: string; kind: "quick" | "tab" | "table"; status: "open" | "paid" | "voided" | "merged";
  name: string | null; spotId: string | null; spotLabel: string | null; guests: number | null; serverId: string | null; serverName: string | null;
  openedAt: string; closedAt: string | null; subtotalMinor: number; lineDiscountMinor: number; discountMinor: number;
  discount: { kind: "percent" | "amount"; value: number; reason: string } | null; serviceRateBp: number; serviceWaived: boolean; serviceMinor: number;
  taxMinor: number; totalMinor: number; paidMinor: number; dueMinor: number; tipMinor: number; refundedMinor: number; version: number;
  lines: PosLine[]; tenders: PosTender[]; refunds: { id: string; tenderId: string; amountMinor: number; reason: string; createdAt: string }[];
};
export type PosBoard = {
  venue: { id: string; name: string; slug: string };
  level: number; me: string; hasPin: boolean; modules: Record<string, boolean>; businessDate: string;
  settings: { tax_rate_bp: number; service_rate_bp: number; discount_without_approval_bp: number; cash_out_without_approval_minor: number; close_difference_tolerance_minor: number; receipt_footer: string };
  terminals: { id: string; name: string; kind: string; verification: string; lastSeenAt: string | null; session: { id: string; openedAt: string; openedBy: string; businessDate: string; openingFloatMinor: number; expectedCashMinor: number | null } | null }[];
  spots: { id: string; label: string; area: string; checkId: string | null }[];
  openChecks: { id: string; number: number; kind: PosCheck["kind"]; name: string | null; spotId: string | null; spotLabel: string | null; guests: number | null; serverId: string | null; totalMinor: number; paidMinor: number; openedAt: string; unsent: number }[];
  staff: { id: string; name: string; hasPin: boolean }[];
  catalog: { id: string; label: string; products: { id: string; name: string; size: string; priceMinor: number; available: boolean; taxRateBp: number }[] }[];
};
export type SessionSummary = {
  sessionId: string; terminal: string; status: "open" | "closed"; businessDate: string; openedAt: string; closedAt: string | null;
  openingFloatMinor: number; byMethod: Record<string, { count: number; amountMinor: number; tipMinor: number }>; paymentsMinor: number; tipsMinor: number;
  refundsMinor: number; cashInMinor: number; cashOutMinor: number; cashSalesMinor: number; cashRefundsMinor: number; expectedCashMinor: number;
  countedCashMinor: number | null; differenceMinor: number | null; checksPaid: number; voidedTenders: number;
};
export const METHOD_LABEL: Record<TenderMethod, string> = {
  cash: "Efectivo", card_external: "Tarjeta (datáfono)", sinpe: "SINPE Móvil", transfer: "Transferencia", voucher: "Vale", other: "Otro",
};
export const LEVEL = { kitchen: 1, sell: 2, cash: 3, manage: 4 } as const;

export type ModifierGroup = { id: string; name: string; minSelect: number; maxSelect: number; position: number; options: { id: string; name: string; priceDeltaMinor: number; available: boolean }[] };
export type CatalogExtras = {
  groups: ModifierGroup[];
  productGroups: Record<string, string[]>;
  codes: Record<string, { sku: string | null; barcode: string | null; cabysCode: string | null; station: string | null }>;
  categoryStations: Record<string, string>;
};
export const EMPTY_EXTRAS: CatalogExtras = { groups: [], productGroups: {}, codes: {}, categoryStations: {} };
export type KdsStatus = "new" | "preparing" | "ready" | "served";
export type KdsBoard = {
  venueId: string; now: string; stations: string[];
  tickets: { checkId: string; number: number; kind: PosCheck["kind"]; name: string | null; table: string | null; guests: number | null; firstSentAt: string;
    lines: { id: string; name: string; quantity: number; modifiers: PosModifier[]; note: string | null; seat: number | null; station: string; status: KdsStatus; sentAt: string; updatedAt: string | null }[] }[];
  recent: { id: string; checkNumber: number; name: string; quantity: number; station: string; servedAt: string }[];
};
