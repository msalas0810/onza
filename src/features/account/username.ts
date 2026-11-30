/** @usuario sugerido a partir del nombre o del correo: solo letras, números, punto y guion bajo (3–20). */
export function suggestUsername(name: string, email: string | null | undefined) {
  const base = (name || (email ?? "").split("@")[0] || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_.]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .replace(/\.{2,}/g, ".")
    .slice(0, 20);
  return base.length >= 3 ? base : "";
}

