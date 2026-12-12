import { z } from "zod";

/** Comandos de caja que acepta `/api/pos/commands`. La base vuelve a validar todo (rol, local, montos, estado). */
const uuid = z.string().uuid();
const key = z.string().min(8).max(100);
const minor = z.number().int().min(0).max(100_000_000);
const reason = z.string().trim().min(1).max(200);
const approval = z.object({ userId: uuid, pin: z.string().regex(/^\d{4,8}$/) }).optional();
const tender = z.object({
  method: z.enum(["cash", "card_external", "sinpe", "transfer", "voucher", "other"]),
  amountMinor: minor.min(1),
  tipMinor: minor.optional(),
  tenderedMinor: minor.optional(),
  reference: z.string().trim().max(60).optional(),
});
const item = z.object({
  productId: uuid,
  quantity: z.number().int().min(1).max(999),
  expectedPriceMinor: minor.optional(),
  note: z.string().trim().max(200).optional(),
  seat: z.number().int().min(1).max(50).optional(),
  modifierIds: z.array(uuid).max(40).optional(),
});
const station = z.string().trim().max(30);
/** Cantidad de insumo en su unidad base (ml, g o unidad), hasta tres decimales. */
const qty = z.number().min(0).max(1_000_000_000).refine((n) => Math.abs(Math.round(n * 1000) - n * 1000) < 1e-6, "Máximo tres decimales");
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const posCommandSchema = z.discriminatedUnion("command", [
  z.object({ command: z.literal("pin_set"), pin: z.string().regex(/^\d{4,8}$/) }),
  z.object({ command: z.literal("module_set"), venueId: uuid, module: z.enum(["pos", "tables", "kds", "inventory", "recipes", "purchasing", "invoicing", "connect", "events", "loyalty", "offline", "devices", "ai"]), enabled: z.boolean() }),
  z.object({
    command: z.literal("settings_save"), venueId: uuid,
    taxRateBp: z.number().int().min(0).max(10000).optional(), serviceRateBp: z.number().int().min(0).max(3000).optional(),
    discountWithoutApprovalBp: z.number().int().min(0).max(10000).optional(), cashOutWithoutApprovalMinor: minor.optional(),
    closeDifferenceToleranceMinor: minor.optional(), receiptFooter: z.string().max(300).optional(),
  }),
  z.object({
    command: z.literal("terminal_save"), venueId: uuid, id: uuid.optional(), name: z.string().trim().min(1).max(40).optional(),
    kind: z.enum(["register", "handheld", "kds", "printer", "display", "scanner", "drawer", "scale", "payment_terminal", "sensor"]).optional(),
    verification: z.enum(["theoretical", "simulated", "verified"]).optional(), status: z.enum(["active", "retired"]).optional(),
  }),
  z.object({ command: z.literal("terminal_heartbeat"), id: uuid, status: z.record(z.string(), z.union([z.string().max(200), z.number(), z.boolean(), z.null()])).optional() }),
  z.object({ command: z.literal("session_open"), terminalId: uuid, openingFloatMinor: minor }),
  z.object({ command: z.literal("cash_move"), sessionId: uuid, kind: z.enum(["cash_in", "cash_out"]), amountMinor: minor.min(1), reason, approval }),
  z.object({ command: z.literal("session_close"), sessionId: uuid, countedCashMinor: minor, denominations: z.record(z.string(), z.number().int().min(0).max(100000)).optional(), note: z.string().trim().max(500).optional(), approval }),
  z.object({ command: z.literal("session_report"), sessionId: uuid }),
  z.object({ command: z.literal("check_open"), venueId: uuid, kind: z.enum(["quick", "tab", "table"]).optional(), name: z.string().trim().max(60).optional(), spotId: uuid.optional(), guests: z.number().int().min(1).max(200).optional(), serverId: uuid.optional(), sessionId: uuid.optional(), service: z.boolean().optional(), idempotencyKey: key }),
  z.object({ command: z.literal("check_update"), checkId: uuid, name: z.string().trim().max(60).optional(), spotId: uuid.nullable().optional(), guests: z.number().int().min(1).max(200).optional(), serverId: uuid.optional() }),
  z.object({ command: z.literal("check_add"), checkId: uuid, items: z.array(item).min(1).max(50), idempotencyKey: key }),
  z.object({ command: z.literal("check_send"), checkId: uuid }),
  z.object({ command: z.literal("line_void"), lineId: uuid, reason, restock: z.boolean().optional(), approval }),
  z.object({ command: z.literal("line_comp"), lineId: uuid, reason, comp: z.boolean().optional(), approval }),
  z.object({ command: z.literal("check_discount"), checkId: uuid, kind: z.enum(["percent", "amount"]).nullable(), value: z.number().int().min(1).max(100_000_000).optional(), reason: z.string().trim().max(200).optional(), approval }),
  z.object({ command: z.literal("check_service"), checkId: uuid, waived: z.boolean(), approval }),
  z.object({ command: z.literal("check_move_lines"), fromCheckId: uuid, toCheckId: uuid.optional(), name: z.string().trim().max(60).optional(), lines: z.array(z.object({ lineId: uuid, quantity: z.number().int().min(1).max(999).optional() })).min(1).max(100), idempotencyKey: key }),
  z.object({ command: z.literal("check_merge"), fromCheckId: uuid, toCheckId: uuid }),
  z.object({ command: z.literal("check_void"), checkId: uuid, reason, approval }),
  z.object({ command: z.literal("check_pay"), checkId: uuid, sessionId: uuid, tenders: z.array(tender).min(1).max(10), idempotencyKey: key }),
  z.object({ command: z.literal("tender_void"), tenderId: uuid, reason, approval }),
  z.object({ command: z.literal("refund"), tenderId: uuid, amountMinor: minor.min(1), reason: z.string().trim().min(3).max(200), sessionId: uuid.optional(), restock: z.array(z.object({ lineId: uuid, quantity: z.number().int().min(1).max(999).optional() })).max(100).optional(), approval, idempotencyKey: key }),
  z.object({ command: z.literal("check_get"), checkId: uuid }),
  z.object({ command: z.literal("board"), venueId: uuid }),
  z.object({ command: z.literal("catalog_extras"), venueId: uuid }),
  z.object({
    command: z.literal("modifier_group_save"), venueId: uuid, groupId: uuid.optional(), name: z.string().trim().min(1).max(60),
    minSelect: z.number().int().min(0).max(20), maxSelect: z.number().int().min(1).max(20), position: z.number().int().min(0).max(1000).optional(),
    options: z.array(z.object({ id: uuid.optional(), name: z.string().trim().min(1).max(60), priceDeltaMinor: minor.max(10_000_000).optional(), available: z.boolean().optional() })).min(1).max(40),
  }),
  z.object({ command: z.literal("modifier_group_archive"), groupId: uuid }),
  z.object({ command: z.literal("product_modifiers_set"), productId: uuid, groupIds: z.array(uuid).max(20) }),
  z.object({
    command: z.literal("product_codes_save"), productId: uuid, sku: z.string().trim().max(40).optional(), barcode: z.string().trim().max(40).optional(),
    cabysCode: z.string().trim().regex(/^(\d{13})?$/).optional(), station: station.optional(), taxRateBp: z.number().int().min(0).max(10000).nullable().optional(),
  }),
  z.object({ command: z.literal("category_station_save"), categoryId: uuid, station }),
  z.object({ command: z.literal("kds_board"), venueId: uuid, station: station.optional() }),
  z.object({ command: z.literal("kds_bump"), lineIds: z.array(uuid).min(1).max(50), status: z.enum(["new", "preparing", "ready", "served"]) }),
  z.object({ command: z.literal("inventory_item_save"), venueId: uuid, itemId: uuid.optional(), name: z.string().trim().min(1).max(80), unit: z.enum(["ml", "g", "unit"]), reorderLevel: qty.optional(), archived: z.boolean().optional() }),
  z.object({ command: z.literal("recipe_set"), productId: uuid, components: z.array(z.object({ itemId: uuid, quantity: qty.positive() })).max(30) }),
  z.object({ command: z.literal("inventory_receive"), itemId: uuid, quantity: qty.positive(), totalCostMinor: minor, supplier: z.string().trim().max(80).optional(), reference: z.string().trim().max(60).optional(), note: z.string().trim().max(200).optional(), idempotencyKey: key }),
  z.object({ command: z.literal("inventory_waste"), itemId: uuid, quantity: qty.positive(), reason }),
  z.object({ command: z.literal("inventory_count"), venueId: uuid, counts: z.array(z.object({ itemId: uuid, counted: qty })).min(1).max(500), note: z.string().trim().max(200).optional() }),
  z.object({ command: z.literal("inventory_overview"), venueId: uuid, from: day.optional(), to: day.optional() }),
  z.object({ command: z.literal("settlement_record"), venueId: uuid, businessDate: day, method: z.enum(["card_external", "sinpe", "transfer"]), declaredMinor: minor, reference: z.string().trim().max(60).optional(), note: z.string().trim().max(300).optional() }),
  z.object({ command: z.literal("reconciliation"), venueId: uuid, from: day.optional(), to: day.optional() }),
  z.object({ command: z.literal("clock"), venueId: uuid, action: z.enum(["in", "out"]) }),
  z.object({ command: z.literal("clock_status"), venueId: uuid }),
  z.object({ command: z.literal("time_adjust"), entryId: uuid, clockIn: z.string().datetime({ offset: true }).optional(), clockOut: z.string().datetime({ offset: true }).nullable().optional(), reason }),
  z.object({ command: z.literal("timesheet"), venueId: uuid, from: day.optional(), to: day.optional() }),
  z.object({ command: z.literal("loss_signals"), venueId: uuid, from: day.optional(), to: day.optional() }),
  // Plano de mesas
  z.object({ command: z.literal("floor_get"), venueId: uuid }),
  z.object({
    command: z.literal("floor_save"), venueId: uuid,
    spots: z.array(z.object({
      spotId: uuid, x: z.number().int().min(0).max(1000), y: z.number().int().min(0).max(1000), w: z.number().int().min(30).max(400), h: z.number().int().min(30).max(400),
      shape: z.enum(["square", "round", "rect"]), seats: z.number().int().min(1).max(50), serverId: uuid.nullable().optional(), minSpendMinor: minor.optional(),
    })).min(1).max(300),
  }),
  z.object({ command: z.literal("spot_assign"), spotId: uuid, serverId: uuid.nullable() }),
  // Precios (caja)
  z.object({ command: z.literal("price_rules_list"), venueId: uuid }),
  z.object({
    command: z.literal("price_rule_save"), venueId: uuid, ruleId: uuid.optional(), name: z.string().trim().min(1).max(60),
    kind: z.enum(["happy_hour", "schedule", "event", "quantity", "promo"]), effect: z.enum(["percent", "amount_off", "fixed_price"]), value: z.number().int().min(0).max(100_000_000),
    productIds: z.array(uuid).max(200).optional(), categoryIds: z.array(uuid).max(50).optional(), days: z.array(z.number().int().min(0).max(6)).max(7).optional(),
    startsAt: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).nullable().optional(), endsAt: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).nullable().optional(),
    validFrom: day.nullable().optional(), validTo: day.nullable().optional(), minQty: z.number().int().min(1).max(999).optional(),
    priority: z.number().int().min(0).max(1000).optional(), active: z.boolean().optional(),
  }),
  z.object({ command: z.literal("price_rule_archive"), ruleId: uuid, archived: z.boolean().optional() }),
  z.object({ command: z.literal("price_quote"), productId: uuid, quantity: z.number().int().min(1).max(999).optional() }),
  // Facturación electrónica (núcleo: sin XML ni envío a Hacienda)
  z.object({ command: z.literal("fiscal_settings_get"), venueId: uuid }),
  z.object({
    command: z.literal("fiscal_settings_save"), venueId: uuid, mode: z.enum(["off", "external", "onza"]), issuerIdType: z.enum(["01", "02", "03", "04"]).optional(),
    issuerId: z.string().regex(/^\d{9,12}$/).optional(), issuerName: z.string().trim().max(100).optional(), branch: z.number().int().min(1).max(999).optional(),
    terminalNo: z.number().int().min(1).max(99999).optional(), environment: z.enum(["sandbox", "production"]).optional(), contingency: z.boolean().optional(),
  }),
  z.object({ command: z.literal("fiscal_readiness"), checkId: uuid }),
  z.object({
    command: z.literal("fiscal_issue"), checkId: uuid, docType: z.enum(["tiquete", "factura"]),
    receiver: z.object({ idType: z.enum(["01", "02", "03", "04"]), id: z.string().regex(/^\d{9,12}$/), name: z.string().trim().min(1).max(100), email: z.string().email().max(120).optional() }).optional(),
  }),
  z.object({ command: z.literal("fiscal_mark_external"), checkId: uuid, reference: z.string().trim().min(1).max(60) }),
  z.object({ command: z.literal("fiscal_credit_note"), documentId: uuid, reason: z.string().trim().min(3).max(200), amountMinor: minor.min(1).optional(), idempotencyKey: key }),
  z.object({ command: z.literal("fiscal_debit_note"), documentId: uuid, reason: z.string().trim().min(3).max(200), amountMinor: minor.min(1), idempotencyKey: key }),
  z.object({ command: z.literal("fiscal_cancel"), documentId: uuid, reason: z.string().trim().min(3).max(200) }),
  z.object({ command: z.literal("fiscal_retry"), documentId: uuid }),
  z.object({ command: z.literal("fiscal_documents_list"), venueId: uuid, status: z.string().trim().max(30).optional() }),
]);
export type PosCommand = z.infer<typeof posCommandSchema>;

/** Comando → función de la base. Lista cerrada: ninguna otra función se puede invocar desde esta ruta. */
export const POS_RPC: Record<PosCommand["command"], string> = {
  pin_set: "pos_pin_set", module_set: "venue_module_set", settings_save: "pos_settings_save", terminal_save: "pos_terminal_save",
  terminal_heartbeat: "pos_terminal_heartbeat", session_open: "pos_session_open", cash_move: "pos_cash_move", session_close: "pos_session_close",
  session_report: "pos_session_report", check_open: "pos_check_open", check_update: "pos_check_update", check_add: "pos_check_add",
  check_send: "pos_check_send", line_void: "pos_line_void", line_comp: "pos_line_comp", check_discount: "pos_check_discount",
  check_service: "pos_check_service", check_move_lines: "pos_check_move_lines", check_merge: "pos_check_merge", check_void: "pos_check_void",
  check_pay: "pos_check_pay", tender_void: "pos_tender_void", refund: "pos_refund", check_get: "pos_check_get", board: "pos_board",
  catalog_extras: "pos_catalog_extras", modifier_group_save: "pos_modifier_group_save", modifier_group_archive: "pos_modifier_group_archive",
  product_modifiers_set: "pos_product_modifiers_set", product_codes_save: "pos_product_codes_save", category_station_save: "pos_category_station_save",
  kds_board: "pos_kds_board", kds_bump: "pos_kds_bump",
  inventory_item_save: "inventory_item_save", recipe_set: "recipe_set", inventory_receive: "inventory_receive", inventory_waste: "inventory_waste",
  inventory_count: "inventory_count", inventory_overview: "inventory_overview",
  settlement_record: "pos_settlement_record", reconciliation: "pos_reconciliation",
  floor_get: "pos_floor_get", floor_save: "pos_floor_save", spot_assign: "pos_spot_assign",
  price_rules_list: "pos_price_rules_list", price_rule_save: "pos_price_rule_save", price_rule_archive: "pos_price_rule_archive", price_quote: "pos_price_quote",
  fiscal_settings_get: "fiscal_settings_get", fiscal_settings_save: "fiscal_settings_save", fiscal_readiness: "fiscal_readiness", fiscal_issue: "fiscal_issue",
  fiscal_mark_external: "fiscal_mark_external", fiscal_credit_note: "fiscal_credit_note", fiscal_debit_note: "fiscal_debit_note", fiscal_cancel: "fiscal_cancel",
  fiscal_retry: "fiscal_retry", fiscal_documents_list: "fiscal_documents_list",
  clock: "pos_clock", clock_status: "pos_clock_status", time_adjust: "pos_time_adjust", timesheet: "pos_timesheet", loss_signals: "pos_loss_signals",
};
