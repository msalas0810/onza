import { NextResponse } from "next/server";
import { GOOGLE_NONCE_COOKIE } from "@/lib/auth/google-config";

export const dynamic = "force-dynamic";

/** Nonce de un solo uso para este intento: viaja al navegador (Google lo firma dentro del ID token) y queda en una cookie httpOnly. */
export async function GET(request: Request) {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const nonce = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const response = NextResponse.json({ nonce }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(GOOGLE_NONCE_COOKIE, nonce, {
    httpOnly: true,
    secure: new URL(request.url).protocol === "https:",
    sameSite: "lax",
    path: "/api/auth/google",
    maxAge: 600,
  });
  return response;
}
