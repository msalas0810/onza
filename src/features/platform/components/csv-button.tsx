"use client";
import { Button } from "@/components/ui/primitives";

/** Descarga de una tabla como CSV, armada en el navegador con lo que ya está en pantalla. Las celdas que parecen fórmulas se neutralizan. */
const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
export function CsvButton({ label, filename, header, rows }: { label: string; filename: string; header: string[]; rows: (string | number | null)[][] }) {
  return (
    <Button
      type="button"
      variant="secondary"
      disabled={rows.length === 0}
      onClick={() => {
        const body = [header, ...rows].map((r) => r.map(cell).join(",")).join("\n");
        const url = URL.createObjectURL(new Blob(["﻿" + body], { type: "text/csv;charset=utf-8" }));
        const a = Object.assign(document.createElement("a"), { href: url, download: filename });
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      }}
    >
      {label}
    </Button>
  );
}
