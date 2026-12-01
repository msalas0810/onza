import { redirect } from "next/navigation";

/** La antigua página de /onza vive ahora dentro del panel: el enlace viejo sigue funcionando. */
export default function Page() {
  redirect("/admin/moderacion");
}
