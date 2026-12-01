import type { NextConfig } from "next";
import { securityHeaders } from "./src/lib/security-headers";

const config: NextConfig = {
  poweredByHeader: false,
  // Commit con el que se compiló (lo fija GitHub Actions). Solo lo lee /api/health, para poder comprobar desde fuera qué versión
  // está publicada. No es un secreto: es el hash público del commit.
  env: { ONZA_BUILD_COMMIT: process.env.GITHUB_SHA ?? "" },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders(),
      },
    ];
  },
};
export default config;
