import Link from "next/link";

export type TabItem = { id: string; label: string; href: string };

/** Pestañas como enlaces: la URL guarda dónde está la persona, así «Volver» y recargar conservan el contexto. */
export function TabNav({ label, tabs, active }: { label: string; tabs: readonly TabItem[]; active: string }) {
  return (
    <nav className="chips" aria-label={label}>
      {tabs.map((t) => (
        <Link key={t.id} className="chip" href={t.href} aria-current={t.id === active ? "page" : undefined}>{t.label}</Link>
      ))}
    </nav>
  );
}
