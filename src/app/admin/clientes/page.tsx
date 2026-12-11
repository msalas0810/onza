import { Button, TextField } from "@/components/ui/primitives";
import { requirePlatformPage } from "@/lib/platform/page-guard";
import { PlatformShell } from "@/features/platform/components/platform-shell";
import type { Column, Row } from "@/features/platform/components/data-table";
import { CustomersTable } from "@/features/platform/components/customers-table";
import type { UserRow } from "@/features/platform/types";
import styles from "@/features/platform/components/platform.module.css";

export const dynamic = "force-dynamic";
const columns: Column[] = [
  { key: "email", label: "Correo", hrefKey: "href" },
  { key: "name", label: "Nombre" },
  { key: "username", label: "Usuario" },
  { key: "since", label: "Alta", type: "date" },
];

/** Cuentas personales (clientes). Buscar va al servidor (hasta 200 resultados); la tabla filtra y exporta lo que llegó. */
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const { db, email } = await requirePlatformPage("/admin/clientes");
  const { data, error } = await db.rpc("platform_users_list", { input: { kind: "consumers", q: (q ?? "").slice(0, 100), limit: 200 } });
  if (error) throw new Error(error.message);
  const items = (data as unknown as { items: UserRow[] }).items;
  const rows: Row[] = items.map((u) => ({ id: u.user_id ?? null, email: u.email, name: u.name ?? null, username: u.username ?? null, since: u.since ?? null, href: u.user_id ? `/admin/clientes/${u.user_id}` : null }));
  return (
    <PlatformShell active="clientes" email={email}>
      <div className={styles.head}><h1 className="title-dot">Clientes</h1></div>
      <form className={styles.filters} method="get" role="search">
        <TextField label="Buscar por correo o usuario" name="q" defaultValue={q ?? ""} maxLength={100} />
        <Button variant="secondary" type="submit">Buscar</Button>
      </form>
      {items.length === 200 && <p className={styles.muted}>Se muestran los primeros 200 resultados. Escriba una búsqueda más precisa.</p>}
      <CustomersTable columns={columns} rows={rows} />
      <p className={styles.muted}>Suspender, reactivar y eliminar piden segundo factor y quedan en la auditoría. El teléfono se muestra enmascarado.</p>
    </PlatformShell>
  );
}
