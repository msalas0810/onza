import { describe, expect, it } from "vitest";
import { database } from "./helpers";

// Migraciones 045–051: se recuperaron del historial de `onza-dev` (supabase_migrations.schema_migrations) y se versionaron acá.
// Estas pruebas fijan lo que no debe cambiar sin que alguien lo note: los flags de demo no abren nada en un proyecto
// de producción, la guarda de OTP limita los reintentos y los objetos nuevos existen.

const IP = "a".repeat(32);

describe("migraciones 045–051 (demo, invitados y OTP)", () => {
  it("crean los objetos esperados sobre la cadena 001–044", async () => {
    const db = await database();
    try {
      const rows = (
        await db.query<{ ok: boolean }>(
          `select to_regprocedure('public.staff_password_login_enabled()') is not null
             and to_regprocedure('public.demo_refresh_activity()') is not null
             and to_regprocedure('public.platform_venue_assign_org(jsonb)') is not null
             and to_regprocedure('public.claim_guest_orders(uuid,uuid)') is not null
             and to_regprocedure('public.otp_guard(text,text,text)') is not null
             and to_regprocedure('private.loyalty_user()') is not null
             and to_regclass('private.demo_crowd') is not null
             and to_regclass('private.otp_requests') is not null
             and exists(select 1 from information_schema.columns where table_schema='public' and table_name='orders' and column_name='guest')
             and exists(select 1 from pg_indexes where indexname='platform_operators_single') as ok`,
        )
      ).rows;
      expect(rows[0].ok).toBe(true);
    } finally {
      await db.close();
    }
  });

  it("los flags de demo no se pueden encender sin demo_enabled, ni apagar demo con un flag encendido", async () => {
    const db = await database();
    try {
      await db.exec(
        "update private.configuration set demo_enabled=false where id",
      );
      await expect(
        db.exec(
          "update private.configuration set staff_password_login=true where id",
        ),
      ).rejects.toThrow(/DEMO_FLAGS_REQUIRE_DEMO/);
      await expect(
        db.exec(
          "update private.configuration set platform_mfa_optional=true where id",
        ),
      ).rejects.toThrow(/DEMO_FLAGS_REQUIRE_DEMO/);
      await db.exec(
        "update private.configuration set demo_enabled=true, staff_password_login=true where id",
      );
      await expect(
        db.exec("update private.configuration set demo_enabled=false where id"),
      ).rejects.toThrow(/DEMO_FLAGS_REQUIRE_DEMO/);
    } finally {
      await db.close();
    }
  });

  it("staff_password_login_enabled es falso por defecto y solo se abre con demo_enabled", async () => {
    const db = await database();
    try {
      const enabled = async () =>
        (
          await db.query<{ v: boolean }>(
            "select public.staff_password_login_enabled() v",
          )
        ).rows[0].v;
      expect(await enabled()).toBe(false);
      await db.exec(
        "update private.configuration set demo_enabled=true, staff_password_login=true where id",
      );
      expect(await enabled()).toBe(true);
      await db.exec(
        "update private.configuration set staff_password_login=false where id; update private.configuration set demo_enabled=false where id",
      );
      expect(await enabled()).toBe(false);
    } finally {
      await db.close();
    }
  });

  it("otp_guard exige espera entre envíos y bloquea tras cinco verificaciones fallidas", async () => {
    const db = await database();
    try {
      const guard = async (phone: string, kind: string) =>
        (
          await db.query<{ r: string }>("select public.otp_guard($1,$2,$3) r", [
            phone,
            IP,
            kind,
          ])
        ).rows[0].r;
      const phone = "+50688887777";
      expect(await guard("no-es-telefono", "send")).toBe("INVALID_PHONE");
      expect(await guard(phone, "send")).toBe("OK");
      expect(await guard(phone, "send")).toBe("RESEND_TOO_SOON");
      expect(await guard(phone, "verify_check")).toBe("OK");
      for (let i = 0; i < 5; i++)
        expect(await guard(phone, "verify_fail")).toBe("OK");
      expect(await guard(phone, "verify_check")).toBe("TOO_MANY_ATTEMPTS");
      expect(await guard(phone, "otra-cosa")).toBe("INVALID_INPUT");
    } finally {
      await db.close();
    }
  });

  it("otp_guard y claim_guest_orders no se pueden ejecutar desde el navegador", async () => {
    const db = await database();
    try {
      await db.exec("set role authenticated");
      await expect(
        db.query("select public.otp_guard('+50688887777',$1,'send')", [IP]),
      ).rejects.toThrow(/permission denied/i);
      await expect(
        db.query("select public.claim_guest_orders($1::uuid,$2::uuid)", [
          "10000000-0000-4000-8000-000000000001",
          "10000000-0000-4000-8000-000000000002",
        ]),
      ).rejects.toThrow(/permission denied/i);
    } finally {
      await db.close();
    }
  });
});
