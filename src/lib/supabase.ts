import "server-only";
import { createClient } from "@supabase/supabase-js";
import { variable } from "./entorno";

export const ETIQUETA_SITIO = "sitio";

const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

/** Lectura pública. Por defecto usa la caché que vacía el webhook; `fresco` va directo a la base. */
export function clientePublico({ fresco = false } = {}) {
  const cache: RequestInit = fresco ? { cache: "no-store" } : { next: { tags: [ETIQUETA_SITIO], revalidate: 3600 } };
  return createClient(variable("NEXT_PUBLIC_SUPABASE_URL"), variable("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"), {
    auth,
    global: { fetch: (url, opciones) => fetch(url, { ...opciones, ...cache }) },
  });
}

/** Salta las reglas de acceso. Solo para crear y consultar pedidos desde el servidor. */
export function clienteServicio() {
  return createClient(variable("NEXT_PUBLIC_SUPABASE_URL"), variable("SUPABASE_SECRET_KEY"), {
    auth,
    global: { fetch: (url, opciones) => fetch(url, { ...opciones, cache: "no-store" }) },
  });
}
