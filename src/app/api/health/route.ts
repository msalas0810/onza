import { NextResponse } from "next/server";
import { launchProfile } from "@/lib/launch-profile";
import { isConfigured } from "@/lib/supabase/config";
export function GET() {
  return NextResponse.json(
    {
      status: isConfigured() ? "configured" : "configuration_required",
      payments: "mock_only",
      // demo | commercial | invalid (src/lib/launch-profile.ts). `commercial` no habilita cobros: solo dice que no hay herramientas de demo.
      profile: launchProfile(),
      // Commit compilado (solo en despliegues hechos por GitHub Actions; en local es null).
      commit: process.env.ONZA_BUILD_COMMIT || null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
