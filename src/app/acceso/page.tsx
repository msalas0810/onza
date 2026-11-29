import Link from "next/link";
import { portalHref } from "@/lib/portal-links";
import { googleClientId } from "@/lib/auth/google-config";
import { AuthForm } from "@/features/account/components/auth-form";
import { safeNext } from "@/lib/access-policy";
import { AccessScreen } from "./access-screen";
import { DemoLogin } from "@/features/demo/components/demo-login";
import { availableDemoRoles } from "@/features/demo/server/demo-accounts";
import { OnzaLogo } from "@/components/ui/brand";
import styles from "./access.module.css";
export const dynamic = "force-dynamic";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;
  const destination = safeNext(next);
  return (
    <AccessScreen>
      <div className={styles.content}>
        <section className={styles.hero} aria-labelledby="access-title">
          <OnzaLogo size="hero" className={styles.brand} />
          <h1 id="access-title" className={styles.title}>
            Pedí tu ronda.
          </h1>
        </section>
        <div className={styles.actions}>
          <AuthForm
            next={destination}
            googleClientId={googleClientId()}
            notice={error ? "El enlace venció o ya se usó. Intentá de nuevo." : undefined}
          />
          <DemoLogin roles={availableDemoRoles()} next={destination} />
          <p className={styles.legal}>
            +18 · <Link href="/policies">Condiciones y privacidad</Link>
          </p>
          <p className={styles.staff}>
            <Link href={portalHref("negocios", "/equipo/acceso")}>Soy del equipo</Link>
          </p>
        </div>
      </div>
    </AccessScreen>
  );
}
