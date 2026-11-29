// Renueva por 3 horas la actividad de la demo (multitud y amigos «en» los locales) para que el mapa tenga calor.
//   node --env-file=.env.local scripts/demo/refresh.mjs
// Lo mismo hace el botón «Refrescar demo» en Mega admin.
import { createClient } from "@supabase/supabase-js";
import { projectRefOf, serviceRoleKey } from "../lib/supabase-management.mjs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (!url) throw new Error("Falta NEXT_PUBLIC_SUPABASE_URL");
const admin = createClient(url, await serviceRoleKey(projectRefOf(url)), { auth: { persistSession: false } });
const { data, error } = await admin.rpc("demo_refresh_activity");
if (error) throw new Error(`demo_refresh_activity: ${error.message}`);
console.log(`Actividad renovada: ${data.people} personas hasta ${new Date(data.expiresAt).toLocaleTimeString("es-CR")}.`);
