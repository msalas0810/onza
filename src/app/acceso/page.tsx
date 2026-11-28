import Link from "next/link";
import { portalHref } from "@/lib/portal-links";
import { googleClientId } from "@/lib/auth/google-config";
import { AuthForm } from "@/features/account/components/auth-form";
import { safeNext } from "@/lib/access-policy";
import { AccessScreen } from "./access-screen";
import { DemoLogin } from "@/features/demo/components/demo-login";
import { demoEnabled } from "@/features/demo/server/demo-accounts";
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
  const showDemo = demoEnabled();
  return (
    <AccessScreen>
      <div className={styles.content}>
        <section className={styles.hero} aria-labelledby="access-title">
          <OnzaLogo size="hero" className={styles.brand} />
          <h1 id="access-title" className={styles.title}>
            Pedí tu ronda.
            <br />
            Retirá en la barra.
          </h1>
        </section>
        <div className={styles.actions}>
          <AuthForm
            next={destination}
            googleClientId={googleClientId()}
            notice={
              error
                ? "El enlace venció o ya se usó. Intentá de nuevo."
                : undefined
            }
          />
          {showDemo && (
            <DemoLogin
              title="O probá una cuenta demo"
              options={[
                { role: "customer", label: "Entrar como cliente demo", next: destination },
              ]}
            />
          )}
          <p className={styles.legal}>
            Al continuar aceptás las <Link href="/policies">condiciones</Link> y
            la <Link href="/policies">política de privacidad</Link>.
            <br />
            Solo mayores de 18 años.
          </p>
          <p className={styles.staff}>
            <Link href={portalHref("negocios", "/equipo/acceso")}>
              ¿Sos personal?
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
              >
                <path d="M4 12h15m-6-6 6 6-6 6" />
              </svg>
            </Link>
          </p>
        </div>
      </div>
    </AccessScreen>
  );
}
