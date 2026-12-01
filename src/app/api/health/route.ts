import { NextResponse } from "next/server";
import { isConfigured } from "@/lib/supabase/config";
export function GET() {
  return NextResponse.json(
    {
      status: isConfigured() ? "configured" : "configuration_required",
      payments: "mock_only",
      // Commit compilado (solo en despliegues hechos por GitHub Actions; en local es null).
      commit: process.env.ONZA_BUILD_COMMIT || null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
