"use client";
import { useRouter } from "next/navigation";
import { ConfirmAction } from "./common";
import { DataTable, type Column, type Row } from "./data-table";
import { usePlatformApi } from "./platform-api";

/**
 * Clientes con acciones del Mega Admin: suspender, reactivar y eliminar la cuenta, una por una o en lote. Usa el mismo comando
 * `user` que Usuarios y permisos (operador verificado, segundo factor y registro en auditoría); nada se decide en el navegador.
 */
export function CustomersTable({ columns, rows }: { columns: Column[]; rows: Row[] }) {
  const api = usePlatformApi();
  const router = useRouter();
  const run = async (action: "suspend" | "unsuspend" | "delete", ids: string[]): Promise<string | null> => {
    for (const userId of ids) {
      const r = await api.command({ command: "user", action, userId });
      if (!r.ok) {
        router.refresh();
        return r.message;
      }
    }
    router.refresh();
    return null;
  };
  return (
    <DataTable id="c" columns={columns} rows={rows} exportName="clientes" empty="No hay cuentas con esa búsqueda." selectable
      rowActions={(r) => {
        const id = String(r.id ?? "");
        if (!id) return null;
        const who = String(r.email ?? "esta cuenta");
        return (
          <>
            <ConfirmAction label="Suspender" title={`Suspender a ${who}`} danger description="No podrá iniciar sesión hasta que usted la reactive." onConfirm={() => run("suspend", [id])} />
            <ConfirmAction label="Reactivar" title={`Reactivar a ${who}`} description="Podrá volver a iniciar sesión." onConfirm={() => run("unsuspend", [id])} />
            <ConfirmAction label="Eliminar" title={`Eliminar a ${who}`} danger requireText="ELIMINAR" description="Se borra la cuenta de acceso. No se puede deshacer." onConfirm={() => run("delete", [id])} />
          </>
        );
      }}
      bulk={(selected, clear) => (
        <ConfirmAction label={`Eliminar ${selected.length} cuenta${selected.length === 1 ? "" : "s"}`} title={`Eliminar ${selected.length} cuenta${selected.length === 1 ? "" : "s"}`} danger requireText="ELIMINAR"
          description="Se borran las cuentas de acceso elegidas. No se puede deshacer."
          onConfirm={async () => {
            const error = await run("delete", selected.map((r) => String(r.id)));
            if (!error) clear();
            return error;
          }} />
      )} />
  );
}
