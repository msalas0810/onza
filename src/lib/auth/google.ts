import { browserDb } from "@/lib/supabase/browser";

/**
 * Inicio de sesión con Google (Supabase Auth). La vuelta llega al callback del MISMO portal (origen actual), que canjea el código
 * por una sesión de ese host. `next` debe ser una ruta relativa del portal; el callback la valida con `safeNext`.
 * Devuelve un mensaje para la pantalla, o `null` si el navegador ya salió hacia Google.
 */
export async function startGoogleSignIn(next: string): Promise<string | null> {
  const origin = window.location.origin;
  const { error } = await browserDb().auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  return error ? "No pudimos abrir Google. Intente de nuevo en unos minutos." : null;
}
