import type { Metadata } from "next";
import { SocialApp } from "@/features/preview-social/social-app";

export const metadata: Metadata = {
  title: "ONZA Social · Preview interactivo",
  description: "Maqueta interactiva con datos ficticios. No usa la base real, pagos ni pedidos.",
  robots: { index: false, follow: false },
};

export default function SocialPreviewPage() {
  return <SocialApp />;
}
