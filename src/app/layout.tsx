import type { Metadata, Viewport } from "next";
import { AppHeader, CustomerNavigation } from "@/components/ui/navigation";
import { AuthSync } from "@/components/ui/auth-sync";
import { CartScope } from "@/features/orders/components/cart-scope";
import { DemoSwitcher } from "@/features/demo/components/demo-switcher";
import { configuredDemoRoles, demoEnabled } from "@/features/demo/server/demo-accounts";
import { hasTesterPass } from "@/features/demo/server/tester-pass";
import { currentUserId } from "@/lib/session-user";
import { socialEnabled } from "@/lib/social-flag";
import { SmoothScroll } from "@/components/motion/smooth-scroll";
import "@/styles/globals.css";
import "@/styles/comanda.css";
import "@/styles/vaso.css";
export const metadata: Metadata = {
  title: "Onza · Pedí y recogé",
  description:
    "Pedí desde el celular y recibilo en tu mesa o retiralo en la barra.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/brand/favicon.svg", apple: "/brand/apple-touch-icon.png" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};
const themeScript = `try{var t=localStorage.getItem('onza-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch{}`;
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const userId = await currentUserId();
  // Herramientas de prueba: solo en el sandbox y solo para quien ya pasó la puerta de testers. El público nunca las ve.
  const testerTools = demoEnabled() && (await hasTesterPass());
  const social = socialEnabled();
  return (
    <html lang="es-CR" data-skin={process.env.ONZA_SKIN === "vaso" ? "vaso" : undefined} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <a className="skip" href="#main">
          Saltar al contenido
        </a>
        <CartScope userId={userId} />
        <AuthSync userId={userId} />
        <SmoothScroll />
        <AppHeader social={social} />
        <main id="main">{children}</main>
        <CustomerNavigation social={social} />
        {testerTools && <DemoSwitcher roles={configuredDemoRoles()} />}
      </body>
    </html>
  );
}
