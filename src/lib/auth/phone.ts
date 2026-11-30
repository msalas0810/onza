/**
 * Números para el acceso por SMS, en formato E.164. Costa Rica (+506) primero: 8 dígitos, móviles empiezan con 5, 6, 7 u 8.
 * Otros países: el prefijo elegido más el número, entre 8 y 15 dígitos en total.
 */
export const PHONE_COUNTRIES = [
  { code: "+506", label: "Costa Rica (+506)" },
  { code: "+1", label: "EE. UU. / Canadá (+1)" },
  { code: "+52", label: "México (+52)" },
  { code: "+505", label: "Nicaragua (+505)" },
  { code: "+507", label: "Panamá (+507)" },
  { code: "+57", label: "Colombia (+57)" },
  { code: "+34", label: "España (+34)" },
] as const;

export function normalizePhone(country: string, raw: string): string | null {
  const digits = (raw ?? "").replace(/\D/g, "");
  const prefix = (country ?? "").replace(/[^\d+]/g, "");
  if (!/^\+[1-9]\d{0,3}$/.test(prefix)) return null;
  // Quien pegó el número con su prefijo (+506 8888 7777) no lo duplica.
  const local = digits.startsWith(prefix.slice(1)) && digits.length > 8 ? digits.slice(prefix.length - 1) : digits;
  if (prefix === "+506") return /^[5-8]\d{7}$/.test(local) ? `+506${local}` : null;
  const full = `${prefix}${local}`;
  return /^\+[1-9]\d{7,14}$/.test(full) ? full : null;
}

/** Para mostrar: +506 8888 7777 → «+506 8888-7777». */
export function maskPhone(e164: string) {
  return e164.startsWith("+506") && e164.length === 12 ? `+506 ${e164.slice(4, 8)}-${e164.slice(8)}` : e164;
}
