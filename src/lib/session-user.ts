import "server-only";
import { isConfigured } from "@/lib/supabase/config";
import { requestUser } from "@/lib/supabase/request-user";

/** Id del usuario con sesión (o null). Solo identifica el carrito local; nunca decide permisos. */
export async function currentUserId() {
  if (!isConfigured()) return null;
  try {
    const { user } = await requestUser();
    return user?.id ?? null;
  } catch {
    return null;
  }
}
