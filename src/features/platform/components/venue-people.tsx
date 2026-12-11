"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Notice, SelectField } from "@/components/ui/primitives";
import { ROLE_LABELS, SCOPED_ROLES, type OrgRole } from "../schemas";
import { usePlatformApi } from "./platform-api";
import { formatDay } from "@/lib/format";
import { ConfirmAction, CopyField, EmailPair, sameEmail } from "./common";
import { notify } from "./undo-stack";
import styles from "./platform.module.css";

type Pending = { id: string; email: string; role: string; venue_ids: string[] | null; expires_at: string };
type Staff = { user_id: string; email: string | null; role: string; status: string };

/**
 * Personal de un local. Se agrega POR CORREO con una invitación (antes había que pegar el UUID de una cuenta de Supabase). Si el local
 * todavía no tiene empresa, primero se le asigna una: el personal pertenece a la empresa y se limita a este local.
 */
export function VenuePeople({ venue, staff, invitations = [], orgs }: { venue: { id: string; name: string; organization_id: string | null; organization: string | null }; staff: Staff[]; invitations?: Pending[]; orgs: { id: string; name: string }[] }) {
  const api = usePlatformApi();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [confirm, setConfirm] = useState("");
  const [role, setRole] = useState<OrgRole>("staff");
  const [org, setOrg] = useState(orgs[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [invite, setInvite] = useState<{ url: string; email: string } | null>(null);
  const emailOk = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) && sameEmail(email, confirm);

  async function assign() {
    setBusy(true);
    setError("");
    const r = await api.command({ command: "venue_assign_org", venueId: venue.id, organizationId: org });
    setBusy(false);
    if (!r.ok) return setError(r.message);
    notify(`«${venue.name}» ahora pertenece a ${orgs.find((o) => o.id === org)?.name ?? "la empresa"}.`);
    router.refresh();
  }
  /** Revoca la pendiente y crea otra igual: el enlace viejo ya no se puede ver (la base solo guarda su hash). */
  async function renew(i: Pending) {
    if (!venue.organization_id) return "Este local no tiene empresa.";
    setError("");
    setInvite(null);
    const gone = await api.command({ command: "invitation_revoke", id: i.id });
    if (!gone.ok) return gone.message;
    const r = await api.command<{ inviteUrl: string }>({ command: "invitation_create", organizationId: venue.organization_id, email: i.email, role: i.role as OrgRole, venueIds: i.venue_ids ?? undefined });
    router.refresh();
    if (!r.ok) return `Se revocó la anterior, pero no se pudo crear la nueva: ${r.message}`;
    setInvite({ url: r.result.inviteUrl, email: i.email });
    return null;
  }
  async function send() {
    if (!venue.organization_id) return;
    setBusy(true);
    setError("");
    setInvite(null);
    const r = await api.command<{ inviteUrl: string }>({ command: "invitation_create", organizationId: venue.organization_id, email: email.trim(), role, venueIds: [venue.id] });
    setBusy(false);
    if (!r.ok) return setError(r.message);
    setInvite({ url: r.result.inviteUrl, email: email.trim() });
    setEmail("");
    setConfirm("");
    notify(`Invitación creada para ${email.trim()}. Copie el enlace: solo se muestra una vez.`);
  }

  return (
    <div className={styles.stack}>
      {error && <Notice tone="danger" title="No se pudo completar">{error}</Notice>}
      {!venue.organization_id ? (
        <section className={styles.card}>
          <h3 style={{ marginTop: 0 }}>Este local todavía no tiene empresa</h3>
          <p className={styles.muted}>El personal se invita a través de la empresa. Asigne una para poder agregar personas.</p>
          {orgs.length === 0 ? (
            <p>No hay empresas activas. <Link href="/admin/nueva-empresa">Cree una empresa</Link>.</p>
          ) : (
            <div className={styles.actions}>
              <SelectField label="Empresa" value={org} onChange={(e) => setOrg(e.target.value)}>{orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</SelectField>
              <Button loading={busy} onClick={assign}>Asignar empresa</Button>
            </div>
          )}
        </section>
      ) : (
        <section className={styles.card}>
          <h3 style={{ marginTop: 0 }}>Agregar personal</h3>
          <p className={styles.muted}>Escriba el correo de la persona. Se crea una invitación de un solo uso para este local; entra con su cuenta de Google. Empresa: <Link href={`/admin/empresas/${venue.organization_id}`}>{venue.organization}</Link>.</p>
          <div className={styles.form}>
            <EmailPair label="Correo" value={email} onChange={setEmail} confirm={confirm} onConfirmChange={setConfirm} />
            <SelectField label="Rol en este local" value={role} onChange={(e) => setRole(e.target.value as OrgRole)}>{SCOPED_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</SelectField>
          </div>
          <div style={{ marginTop: 8 }}><Button loading={busy} disabled={!emailOk} onClick={send}>Crear invitación</Button></div>
          {invite && (
            <div style={{ marginTop: 12 }}>
              <CopyField label={`Enlace de invitación para ${invite.email} (se muestra una sola vez)`} value={invite.url} />
              <p className={styles.muted}>No hay servicio de correo propio: copie el enlace y envíeselo a la persona.</p>
            </div>
          )}
        </section>
      )}
      {invitations.length > 0 && (
        <section className={styles.card}>
          <h3 style={{ marginTop: 0 }}>Invitaciones pendientes</h3>
          <p className={styles.muted}>El enlace solo se muestra al crearlo. Si no llegó o se perdió, genere uno nuevo: el anterior deja de funcionar.</p>
          <div className={styles.scroll}>
            <table className={styles.table}>
              <thead><tr><th>Correo</th><th>Rol</th><th>Vence</th><th /></tr></thead>
              <tbody>
                {invitations.map((i) => (
                  <tr key={i.id}>
                    <td>{i.email}</td><td>{ROLE_LABELS[i.role as OrgRole] ?? i.role}</td><td>{formatDay(i.expires_at)}</td>
                    <td className={styles.actions}>
                      <ConfirmAction label="Nuevo enlace" title="Generar un enlace nuevo" description={`El enlace anterior para ${i.email} deja de funcionar y se crea uno de 7 días.`} onConfirm={() => renew(i)} />
                      <ConfirmAction label="Revocar" title="Revocar la invitación" description="El enlace deja de funcionar." danger
                        onConfirm={async () => { const r = await api.command({ command: "invitation_revoke", id: i.id }); if (r.ok) router.refresh(); return r.ok ? null : r.message; }} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead><tr><th>Correo</th><th>Rol</th><th>Estado</th></tr></thead>
          <tbody>
            {staff.length === 0 && <tr><td colSpan={3} className={styles.muted}>Sin personal asignado.</td></tr>}
            {staff.map((s) => <tr key={s.user_id}><td>{s.email}</td><td>{ROLE_LABELS[s.role as OrgRole] ?? s.role}</td><td>{s.status === "active" ? "Activo" : "Suspendido"}</td></tr>)}
          </tbody>
        </table>
      </div>
      {venue.organization_id && <p className={styles.muted}>Para cambiar roles, quitar acceso o revocar invitaciones pendientes, abra la <Link href={`/admin/empresas/${venue.organization_id}`}>empresa</Link>.</p>}
    </div>
  );
}
