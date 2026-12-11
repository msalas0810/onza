"use client";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/primitives";

export function PrintButton() {
  return <Button variant="secondary" onClick={() => window.print()}><Printer size={16} aria-hidden="true" /> Imprimir</Button>;
}
