import { redirect } from "next/navigation";

/** La tienda vive en Avatar (pestaña Tienda). Este enlace viejo sigue funcionando. */
export default function Page() {
  redirect("/avatar?vista=tienda");
}
