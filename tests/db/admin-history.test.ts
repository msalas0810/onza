import { createHash, randomBytes } from "node:crypto";
import { describe, it, expect } from "vitest";
import { actor, command, createInput, database, ids } from "./helpers";
import { account, as, asOperator, call, owner, type Db } from "./platform-helpers";

/** Mega Admin 2.0 (migración 045): historial de versiones, papelera, restauración por campo, borradores, búsqueda y vistas globales. */
const meta = { requestId: "req-h", ip: "203.0.113.9" };
const ZERO = "00000000-0000-4000-8000-000000000000";
const hashOf = (token: string) => createHash("sha256").update(token).digest("hex");

async function onboard(db: Db, slug = "bar-historia") {
  await asOperator(db);
  return call<{ organization_id: string; venue_id: string }>(db, "platform_onboard", {
    organization: { name: "Bar Historia S.A.", slug, legal_name: "Bar Historia", tax_id: "3101123456", country: "CR" },
    venue: { name: "Bar Historia Centro", slug: `${slug}-centro`, zone: "Centro" },
    owner: { email: `dueno@${slug}.test`, tokenHash: hashOf(randomBytes(32).toString("base64url")) },
    meta,
  });
}

type Version = { id: number; op: string; entity: string; entity_id: string; changed: string[]; actor_email: string | null; reason: string | null; restored_from: number | null };
const versions = async (db: Db, input: Record<string, unknown>) => (await call<{ items: Version[] }>(db, "platform_versions_list", input)).items;
const orgRow = async (db: Db, id: string) => (await owner<{ name: string; notes: string; plan: string }>(db, "select name,notes,plan from public.organizations where id=$1", [id]))[0];

describe("historial: matriz de acceso", () => {
  const fns: [string, unknown[]][] = [
    ["platform_versions_list", [{}]],
    ["platform_version_get", [1]],
    ["platform_trash_list", [{}]],
    ["platform_version_restore", [{ versionId: 1, reason: "motivo largo" }]],
    ["platform_draft_save", [{ key: "x1", payload: {} }]],
    ["platform_draft_get", ["x1"]],
    ["platform_draft_list", []],
    ["platform_draft_delete", ["x1"]],
    ["platform_search", [{ q: "bar" }]],
    ["platform_orders_list", [{}]],
    ["platform_order_get", [ZERO]],
    ["platform_customer_get", [ZERO]],
  ];
  it("cualquier cuenta que no es el operador recibe NOT_FOUND, incluso con segundo factor fresco; anon no puede ejecutarlas", async () => {
    const db = await database();
    try {
      const other = await account(db, "otra@ejemplo.com");
      for (const [fn, args] of fns) {
        await as(db, other, "otra@ejemplo.com", { aal: "aal2", mfaMinutesAgo: 1 });
        await expect(call(db, fn, ...args), fn).rejects.toThrow(/NOT_FOUND/);
      }
      await db.exec("reset role");
      await db.exec("set role anon");
      await expect(call(db, "platform_versions_list", {})).rejects.toThrow(/permission denied/);
      await expect(db.query("select * from private.admin_versions")).rejects.toThrow(/permission denied/);
    } finally {
      await db.close();
    }
  });
});

describe("historial: versiones y restauración", () => {
  it("cada cambio de configuración deja una versión con los campos cambiados y quién lo hizo", async () => {
    const db = await database();
    try {
      const o = await onboard(db);
      await call(db, "platform_org_update", { id: o.organization_id, values: { notes: "Cliente piloto", plan: "premium" }, meta });
      const list = await versions(db, { entity: "public.organizations", entityId: o.organization_id });
      expect(list.map((v) => v.op)).toEqual(["update", "insert"]);
      expect(list[0].changed).toEqual(expect.arrayContaining(["notes", "plan"]));
      expect(list[0].actor_email).toBe("admin.choliempresas@gmail.com");
      // Las transacciones consolidadas no se versionan.
      expect(await owner(db, "select 1 from private.admin_versions where entity in ('public.orders','private.payments')")).toEqual([]);
      // Un update sin cambios reales no ensucia el historial.
      await owner(db, "update public.organizations set name=name where id=$1", [o.organization_id]);
      expect(await versions(db, { entity: "public.organizations", entityId: o.organization_id })).toHaveLength(2);
    } finally {
      await db.close();
    }
  });

  it("deshacer parcial: restaura solo el campo elegido, deja una versión nueva enlazada y una auditoría; rehacer vuelve a aplicarlo", async () => {
    const db = await database();
    try {
      const o = await onboard(db);
      await call(db, "platform_org_update", { id: o.organization_id, values: { notes: "Cliente piloto", plan: "premium" }, meta });
      const [change] = await versions(db, { entity: "public.organizations", entityId: o.organization_id });

      await expect(call(db, "platform_version_restore", { versionId: change.id, fields: ["notes"], reason: "x", meta })).rejects.toThrow(/REASON_REQUIRED/);
      const r = await call<{ ok: boolean; versionId: number; fields: string[] }>(db, "platform_version_restore", { versionId: change.id, fields: ["notes"], reason: "Nota puesta por error", meta });
      expect(r).toMatchObject({ ok: true, fields: ["notes"] });
      expect(await orgRow(db, o.organization_id)).toMatchObject({ notes: "", plan: "premium" });

      await asOperator(db);
      const [restore] = await versions(db, { entity: "public.organizations", entityId: o.organization_id });
      expect(restore).toMatchObject({ id: r.versionId, op: "update", changed: ["notes"], restored_from: change.id, reason: "Nota puesta por error" });
      const audit = await call<{ action: string; details: { fields: string[] } }[]>(db, "platform_audit_list", { action: "history.restore" });
      expect(audit[0].details.fields).toEqual(["notes"]);

      // Rehacer = aplicar los valores posteriores de la versión original.
      await call(db, "platform_version_restore", { versionId: change.id, side: "after", fields: ["notes"], reason: "Rehacer la nota", meta });
      expect(await orgRow(db, o.organization_id)).toMatchObject({ notes: "Cliente piloto", plan: "premium" });
    } finally {
      await db.close();
    }
  });

  it("si el campo cambió después, responde el conflicto sin tocar nada; con force lo aplica", async () => {
    const db = await database();
    try {
      const o = await onboard(db);
      await call(db, "platform_org_update", { id: o.organization_id, values: { notes: "Primera" }, meta });
      const [first] = await versions(db, { entity: "public.organizations", entityId: o.organization_id });
      await call(db, "platform_org_update", { id: o.organization_id, values: { notes: "Segunda" }, meta });

      const c = await call<{ ok: boolean; error: string; conflicts: { field: string; current: string; target: string }[] }>(db, "platform_version_restore", { versionId: first.id, reason: "Volver atrás", meta });
      expect(c).toMatchObject({ ok: false, error: "VERSION_CONFLICT", conflicts: [{ field: "notes", current: "Segunda", target: "" }] });
      expect((await orgRow(db, o.organization_id)).notes).toBe("Segunda");

      await asOperator(db);
      await call(db, "platform_version_restore", { versionId: first.id, reason: "Volver atrás", force: true, meta });
      expect((await orgRow(db, o.organization_id)).notes).toBe("");
    } finally {
      await db.close();
    }
  });

  it("restaurar exige segundo factor reciente; los campos de identidad nunca se restauran; deshacer un alta no va por aquí", async () => {
    const db = await database();
    try {
      const o = await onboard(db);
      await call(db, "platform_org_update", { id: o.organization_id, values: { notes: "Algo" }, meta });
      const [change, created] = await versions(db, { entity: "public.organizations", entityId: o.organization_id });
      await asOperator(db, { aal: "aal1" });
      await expect(call(db, "platform_version_restore", { versionId: change.id, reason: "Sin segundo factor", meta })).rejects.toThrow(/REAUTH_REQUIRED/);
      await asOperator(db);
      await expect(call(db, "platform_version_restore", { versionId: change.id, fields: ["id", "created_at"], reason: "Campos congelados", meta })).rejects.toThrow(/INVALID_INPUT/);
      await expect(call(db, "platform_version_restore", { versionId: created.id, reason: "Deshacer el alta", meta })).rejects.toThrow(/NOT_RESTORABLE/);
      await expect(call(db, "platform_version_restore", { versionId: 999999, reason: "No existe", meta })).rejects.toThrow(/NOT_FOUND/);
      const got = await call<{ old_row: { notes: string }; new_row: { notes: string }; current_row: { notes: string }; frozen: string[]; prev_id: number }>(db, "platform_version_get", change.id);
      expect(got).toMatchObject({ old_row: { notes: "" }, new_row: { notes: "Algo" }, current_row: { notes: "Algo" }, prev_id: created.id });
      expect(got.frozen).toEqual(expect.arrayContaining(["id", "created_at"]));
    } finally {
      await db.close();
    }
  });

  it("los campos de estado y las tablas con reglas propias no se restauran por aquí; mine/after acotan las versiones de una acción", async () => {
    const db = await database();
    try {
      const o = await onboard(db);
      const mark = (await call<{ max_id: number }>(db, "platform_versions_list", { limit: 1 })).max_id;
      await call(db, "platform_org_set_status", { id: o.organization_id, status: "suspended", reason: "Falta de pago", meta });
      const mine = await versions(db, { after: mark, mine: true });
      expect(mine.some((v) => v.entity === "public.organizations" && v.changed.includes("status"))).toBe(true);
      const statusChange = mine.find((v) => v.entity === "public.organizations")!;
      // Solo cambiaron campos congelados (estado): no queda nada restaurable.
      await expect(call(db, "platform_version_restore", { versionId: statusChange.id, reason: "Reactivar por historial", meta })).rejects.toThrow(/INVALID_INPUT/);
      // Otra cuenta no aparece con mine=true.
      expect(await versions(db, { after: mark + 1000, mine: true })).toEqual([]);
      // Programa de puntos: historial visible, restauración desde su módulo.
      await owner(db, "insert into public.loyalty_programs(venue_id,enabled,base_percent) values($1,true,5)", [ids.venue]);
      await owner(db, "update public.loyalty_programs set base_percent=10 where venue_id=$1", [ids.venue]);
      await asOperator(db);
      const [lp] = await versions(db, { entity: "public.loyalty_programs" });
      expect(lp).toMatchObject({ entity_id: ids.venue, op: "update" });
      await expect(call(db, "platform_version_restore", { versionId: lp.id, reason: "Volver al 5 %", meta })).rejects.toThrow(/NOT_RESTORABLE/);
    } finally {
      await db.close();
    }
  });

  it("papelera: un local eliminado aparece en la papelera, se recupera completo y sale de ella", async () => {
    const db = await database();
    try {
      const o = await onboard(db);
      await call(db, "platform_venue_set_status", { id: o.venue_id, action: "archive", meta });
      await call(db, "platform_venue_delete", { id: o.venue_id, confirmSlug: "bar-historia-centro", meta });
      expect(await owner(db, "select 1 from public.venues where id=$1", [o.venue_id])).toEqual([]);
      const trash = (await call<{ items: { id: number; entity: string; entity_id: string; title: string }[] }>(db, "platform_trash_list", {})).items;
      const item = trash.find((t) => t.entity_id === o.venue_id);
      expect(item).toMatchObject({ entity: "public.venues", title: "Bar Historia Centro" });

      const r = await call<{ ok: boolean }>(db, "platform_version_restore", { versionId: item!.id, reason: "Eliminado por error", meta });
      expect(r.ok).toBe(true);
      expect(await owner(db, "select name,organization_id from public.venues where id=$1", [o.venue_id])).toEqual([{ name: "Bar Historia Centro", organization_id: o.organization_id }]);
      await asOperator(db);
      await expect(call(db, "platform_version_restore", { versionId: item!.id, reason: "Otra vez", meta })).rejects.toThrow(/ALREADY_EXISTS/);
      const after = (await call<{ items: { entity_id: string }[] }>(db, "platform_trash_list", {})).items;
      expect(after.find((t) => t.entity_id === o.venue_id)).toBeUndefined();
    } finally {
      await db.close();
    }
  });

  it("un cambio de precio hecho por el local también queda versionado y el operador lo puede revertir", async () => {
    const db = await database();
    try {
      await owner(db, "update public.products set price_minor=price_minor+10000 where id=$1", [ids.product]);
      await asOperator(db);
      const [v] = await versions(db, { entity: "public.products", entityId: ids.product });
      expect(v.changed).toEqual(["price_minor"]);
      const before = (await owner<{ price_minor: number; version: number }>(db, "select price_minor,version from public.products where id=$1", [ids.product]))[0];
      await asOperator(db);
      await call(db, "platform_version_restore", { versionId: v.id, reason: "Precio equivocado", meta });
      const after = (await owner<{ price_minor: number; version: number }>(db, "select price_minor,version from public.products where id=$1", [ids.product]))[0];
      expect(after.price_minor).toBe(before.price_minor - 10000);
      // El producto sube de versión para que los carritos abiertos detecten el cambio.
      expect(after.version).toBe(before.version + 1);
    } finally {
      await db.close();
    }
  });
});

describe("borradores, búsqueda y vistas globales", () => {
  it("los borradores son por cuenta, se guardan, se listan y se borran; el tamaño está acotado", async () => {
    const db = await database();
    try {
      await asOperator(db);
      await call(db, "platform_draft_save", { key: "wizard:nueva-empresa", title: "Bar Nuevo", payload: { step: 2, name: "Bar Nuevo" } });
      await call(db, "platform_draft_save", { key: "wizard:nueva-empresa", title: "Bar Nuevo", payload: { step: 3, name: "Bar Nuevo" } });
      expect(await call(db, "platform_draft_get", "wizard:nueva-empresa")).toMatchObject({ payload: { step: 3 } });
      expect(await call<unknown[]>(db, "platform_draft_list")).toHaveLength(1);
      await expect(call(db, "platform_draft_save", { key: "Mal Clave!", payload: {} })).rejects.toThrow(/INVALID_INPUT/);
      await expect(call(db, "platform_draft_save", { key: "grande", payload: { x: "a".repeat(70000) } })).rejects.toThrow(/INVALID_INPUT/);
      expect(await call(db, "platform_draft_delete", "wizard:nueva-empresa")).toEqual({ deleted: true });
      expect(await call(db, "platform_draft_get", "wizard:nueva-empresa")).toBeNull();
    } finally {
      await db.close();
    }
  });

  it("la búsqueda global encuentra empresas, locales y pedidos; los comodines se escapan", async () => {
    const db = await database();
    try {
      const o = await onboard(db);
      await actor(db, ids.customer, "c-busca", false);
      const created = (await command(db, createInput("busca"))) as { id: string };
      const [{ public_code }] = await owner<{ public_code: string }>(db, "select public_code from public.orders where id=$1", [created.id]);
      await asOperator(db);
      const r = await call<{ items: { kind: string; id: string }[] }>(db, "platform_search", { q: "historia" });
      expect(r.items).toEqual(expect.arrayContaining([expect.objectContaining({ kind: "organization", id: o.organization_id }), expect.objectContaining({ kind: "venue", id: o.venue_id })]));
      const byCode = await call<{ items: { kind: string; id: string }[] }>(db, "platform_search", { q: public_code });
      expect(byCode.items).toEqual(expect.arrayContaining([expect.objectContaining({ kind: "order", id: created.id })]));
      expect((await call<{ items: unknown[] }>(db, "platform_search", { q: "%" })).items).toEqual([]);
    } finally {
      await db.close();
    }
  });

  it("pedidos globales: canal, origen simulado y detalle con artículos, eventos y pago", async () => {
    const db = await database();
    try {
      await actor(db, ids.customer, "c-glob", false);
      const created = (await command(db, createInput("global"))) as { id: string };
      await asOperator(db);
      const list = await call<{ total: number; items: { id: string; channel: string; origin: string }[] }>(db, "platform_orders_list", { channel: "retiro" });
      expect(list.total).toBe(1);
      expect(list.items[0]).toMatchObject({ id: created.id, channel: "retiro", origin: "simulado" });
      expect((await call<{ total: number }>(db, "platform_orders_list", { channel: "mesa" })).total).toBe(0);
      await expect(call(db, "platform_orders_list", { channel: "dron" })).rejects.toThrow(/INVALID_INPUT/);
      const detail = await call<{ items: { quantity: number }[]; payment: { origin: string }; events: unknown[] }>(db, "platform_order_get", created.id);
      expect(detail.items[0].quantity).toBe(2);
      expect(detail.payment.origin).toBe("simulado");
      expect(detail.events.length).toBeGreaterThan(0);
      const tx = await call<{ items: { order_id: string; origin: string }[] }>(db, "platform_transactions_list", {});
      expect(tx.items[0]).toMatchObject({ order_id: created.id, origin: "simulado" });
      const customer = await call<{ orders: { count: number } }>(db, "platform_customer_get", ids.customer);
      expect(customer.orders.count).toBe(1);
    } finally {
      await db.close();
    }
  });
});
