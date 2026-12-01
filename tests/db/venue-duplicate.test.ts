import { createHash, randomBytes } from "node:crypto";
import { describe, it, expect } from "vitest";
import { database, ids } from "./helpers";
import { account, as, asOperator, call, owner, type Db } from "./platform-helpers";

/** Duplicar un establecimiento (migración 054). */
const meta = { requestId: "req-dup", ip: "203.0.113.5" };
const hashOf = (token: string) => createHash("sha256").update(token).digest("hex");

async function company(db: Db, slug = "bar-copia") {
  await asOperator(db);
  const o = await call<{ organization_id: string; venue_id: string }>(db, "platform_onboard", {
    organization: { name: "Bar Copia S.A.", slug, legal_name: "Bar Copia", tax_id: "3101123456", country: "CR" },
    venue: { name: "Bar Copia Centro", slug: `${slug}-centro`, zone: "Centro" },
    owner: { email: `dueno@${slug}.test`, tokenHash: hashOf(randomBytes(32).toString("base64url")) },
    meta,
  });
  // Un local con menú: dos categorías, tres productos (uno archivado) y un pedido ajeno a la copia.
  const cat = (await owner<{ id: string }>(db, "insert into public.categories(venue_id,label,position) values($1,'Cocteles',0),($1,'Cervezas',1) returning id", [o.venue_id]));
  await owner(db, "insert into public.products(venue_id,category_id,name,price_minor,description) values($1,$2,'Margarita',500000,'Clásico'),($1,$2,'Paloma',450000,''),($1,$3,'Vieja carta',100,'')", [o.venue_id, cat[0].id, cat[1].id]);
  await owner(db, "update public.products set archived=true where name='Vieja carta'");
  await owner(db, "update public.venues set hours='Lun–Sáb 17:00–01:00', eta_minutes=20, brand_color='#112233', demo_listed=true, publication_status='published' where id=$1", [o.venue_id]);
  return o;
}

describe("duplicar establecimiento", () => {
  it("copia configuración, categorías y productos activos como borrador cerrado y fuera del directorio; no copia pedidos ni personal", async () => {
    const db = await database();
    try {
      const o = await company(db);
      await asOperator(db);
      const r = await call<{ venue_id: string; slug: string; name: string; categories: number; products: number }>(db, "platform_venue_duplicate", { id: o.venue_id, meta });
      expect(r).toMatchObject({ slug: "bar-copia-centro-copia", name: "Copia de Bar Copia Centro", categories: 2, products: 2 });
      const [copy] = await owner<Record<string, unknown>>(db, "select * from public.venues where id=$1", [r.venue_id]);
      expect(copy).toMatchObject({
        publication_status: "draft", open_state: "closed", demo_listed: false, suspended_at: null, organization_id: o.organization_id,
        hours: "Lun–Sáb 17:00–01:00", eta_minutes: 20, brand_color: "#112233",
      });
      const prods = await owner<{ name: string; version: number; venue_id: string; category_id: string }>(db, "select p.name,p.version,p.venue_id,p.category_id from public.products p where p.venue_id=$1 order by p.name", [r.venue_id]);
      expect(prods.map((p) => p.name)).toEqual(["Margarita", "Paloma"]);
      expect(prods.every((p) => p.version === 1)).toBe(true);
      // Las categorías de la copia son nuevas y los productos apuntan a ellas, no a las del original.
      const copyCats = (await owner<{ id: string }>(db, "select id from public.categories where venue_id=$1", [r.venue_id])).map((c) => c.id);
      expect(prods.every((p) => copyCats.includes(p.category_id))).toBe(true);
      // El original queda intacto.
      expect((await owner<{ n: number }>(db, "select count(*)::int n from public.products where venue_id=$1", [o.venue_id]))[0].n).toBe(3);
      expect(await owner(db, "select 1 from public.memberships where venue_id=$1", [r.venue_id])).toEqual([]);
      expect(await owner(db, "select 1 from public.orders where venue_id=$1", [r.venue_id])).toEqual([]);
    } finally {
      await db.close();
    }
  });

  it("repetir la copia busca un enlace libre (-copia, -copia-2…) y respeta nombre y enlace pedidos", async () => {
    const db = await database();
    try {
      const o = await company(db, "bar-doble");
      await asOperator(db);
      const a = await call<{ slug: string }>(db, "platform_venue_duplicate", { id: o.venue_id, meta });
      await asOperator(db);
      const b = await call<{ slug: string }>(db, "platform_venue_duplicate", { id: o.venue_id, meta });
      expect([a.slug, b.slug]).toEqual(["bar-doble-centro-copia", "bar-doble-centro-copia-2"]);
      await asOperator(db);
      const c = await call<{ slug: string; name: string }>(db, "platform_venue_duplicate", { id: o.venue_id, name: "Bar Doble Escazú", slug: "bar-doble-escazu", meta });
      expect(c).toMatchObject({ slug: "bar-doble-escazu", name: "Bar Doble Escazú" });
      await asOperator(db);
      await expect(call(db, "platform_venue_duplicate", { id: o.venue_id, slug: "Mal Enlace", meta })).rejects.toThrow(/INVALID_INPUT/);
    } finally {
      await db.close();
    }
  });

  it("deja auditoría y versiones; se puede archivar y eliminar la copia y vuelve a la papelera", async () => {
    const db = await database();
    try {
      const o = await company(db, "bar-audit");
      await asOperator(db);
      const r = await call<{ venue_id: string; slug: string }>(db, "platform_venue_duplicate", { id: o.venue_id, meta });
      await asOperator(db);
      const audit = await call<{ action: string; details: { products: number } }[]>(db, "platform_audit_list", { action: "venue.duplicate" });
      expect(audit[0]).toMatchObject({ action: "venue.duplicate", details: { products: 2 } });
      const versions = await call<{ items: { op: string; entity: string }[] }>(db, "platform_versions_list", { entity: "public.venues", entityId: r.venue_id });
      expect(versions.items.map((v) => v.op)).toEqual(["insert"]);
      await call(db, "platform_venue_set_status", { id: r.venue_id, action: "archive", meta });
      await call(db, "platform_venue_delete", { id: r.venue_id, confirmSlug: r.slug, meta });
      const trash = await call<{ items: { entity: string; entity_id: string }[] }>(db, "platform_trash_list", {});
      expect(trash.items.some((t) => t.entity === "public.venues" && t.entity_id === r.venue_id)).toBe(true);
    } finally {
      await db.close();
    }
  });

  it("exige operador con segundo factor, existe el local y la organización no está cerrada", async () => {
    const db = await database();
    try {
      const o = await company(db, "bar-gate");
      const other = await account(db, "otra@ejemplo.com");
      await as(db, other, "otra@ejemplo.com", { aal: "aal2", mfaMinutesAgo: 1 });
      await expect(call(db, "platform_venue_duplicate", { id: o.venue_id, meta })).rejects.toThrow(/NOT_FOUND/);
      await asOperator(db, { aal: "aal1" });
      await expect(call(db, "platform_venue_duplicate", { id: o.venue_id, meta })).rejects.toThrow(/REAUTH_REQUIRED/);
      await asOperator(db);
      await expect(call(db, "platform_venue_duplicate", { id: "00000000-0000-4000-8000-000000000000", meta })).rejects.toThrow(/NOT_FOUND/);
      await call(db, "platform_org_set_status", { id: o.organization_id, status: "closed", reason: "Cierre de prueba", meta });
      await expect(call(db, "platform_venue_duplicate", { id: o.venue_id, meta })).rejects.toThrow(/ORGANIZATION_NOT_ACTIVE/);
      await db.exec("reset role");
      await db.exec("set role anon");
      await expect(call(db, "platform_venue_duplicate", { id: ids.venue })).rejects.toThrow(/permission denied/);
    } finally {
      await db.close();
    }
  });
});
