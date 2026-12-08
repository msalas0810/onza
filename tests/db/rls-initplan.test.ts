import { it, expect } from "vitest";
import { database, actor, command, createInput, ids } from "./helpers";

// 062: auth.uid()/auth.jwt() envueltos en subselect (InitPlan). Mismo significado, una evaluación por consulta.
it("062: las políticas evalúan la identidad una vez por consulta y siguen aislando", async () => {
  const db = await database();
  try {
    const policies = await db.query<{ policyname: string; qual: string }>(
      `select policyname, qual from pg_policies
        where policyname in ('own_membership','orders_read','own_profile','own_staff_account','org_memberships_read')`,
    );
    expect(policies.rows).toHaveLength(5);
    for (const p of policies.rows) {
      // Ninguna llamada directa: todas dentro de un SELECT.
      expect(p.qual.replace(/\(\s*SELECT auth\.(uid|jwt)\(\) AS \w+\)/gi, "")).not.toMatch(/auth\.(uid|jwt)\(\)/);
    }

    await actor(db);
    await command(db, createInput());
    expect((await db.query("select id from public.orders")).rows).toHaveLength(1);
    await actor(db, ids.other);
    expect((await db.query("select id from public.orders")).rows).toHaveLength(0);
    expect((await db.query("select * from public.memberships")).rows).toHaveLength(0);
    await actor(db, ids.staff, "staff-device", false);
    expect((await db.query("select id from public.orders")).rows).toHaveLength(1);
    const own = await db.query<{ user_id: string }>("select user_id from public.memberships");
    expect(own.rows.every((r) => r.user_id === ids.staff)).toBe(true);
    expect(own.rows.length).toBeGreaterThan(0);
  } finally {
    await db.close();
  }
});
