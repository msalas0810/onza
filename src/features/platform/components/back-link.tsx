import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./platform.module.css";

/** «← Volver a …»: cada pantalla de detalle tiene uno, además de las migas, para no quedar sin salida. */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link className={styles.back} href={href}><span aria-hidden>←</span> {children}</Link>;
}
