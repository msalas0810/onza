import { ButtonLink } from "@/components/ui/primitives";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePlatformPage } from "@/lib/platform/page-guard";
import { PlatformShell } from "@/features/platform/components/platform-shell";
import { VersionCompare } from "@/features/platform/components/history-panels";
import { OP_LABELS, type VersionDetail } from "@/features/platform/admin-types";
import { formatDate } from "@/features/platform/types";
import styles from "@/features/platform/components/platform.module.css";

export const dynamic = "force-dynamic";

/** Comparador de una versión: antes, después y valor actual, con restauración total o por campo. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,18}$/.test(id)) notFound();
  const { db, email } = await requirePlatformPage(`/admin/historial/${id}`);
  const { data, error } = await db.rpc("platform_version_get", { p_id: Number(id) });
  if (error?.message.includes("NOT_FOUND")) notFound();
  if (error) throw new Error(error.message);
  const v = data as unknown as VersionDetail;
  return (
    <PlatformShell active="historial" email={email} trail={[{ label: `Versión #${v.id}` }]}>
      <div className={styles.head}>
        <h1 className="title-dot">{v.label}: {v.title}</h1>
        <span className={styles.badge}>{OP_LABELS[v.op]}</span>
      </div>
      <p className={styles.muted}>
        {formatDate(v.at)} · {v.actor_email ?? "Sistema"}{v.reason ? ` · «${v.reason}»` : ""}
        {v.restored_from && <> · restauración de <Link href={`/admin/historial/${v.restored_from}`}>#{v.restored_from}</Link></>}
      </p>
      <div className={styles.actions}>
        {v.prev_id && <ButtonLink variant="secondary" size="sm" href={`/admin/historial/${v.prev_id}`}>Versión anterior</ButtonLink>}
        {v.next_id && <ButtonLink variant="secondary" size="sm" href={`/admin/historial/${v.next_id}`}>Versión siguiente</ButtonLink>}
        <ButtonLink variant="quiet" size="sm" href={`/admin/historial?entidad=${encodeURIComponent(v.entity)}&id=${encodeURIComponent(v.entity_id)}`}>Todo el historial de este registro</ButtonLink>
      </div>
      <VersionCompare version={v} />
    </PlatformShell>
  );
}
