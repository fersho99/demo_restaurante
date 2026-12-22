import "server-only";
import { createClient, type Session } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { variable } from "@/lib/entorno";
import { SITIO } from "@/lib/sitio";
import { type EstadoMesero, falloMesero, type FalloMesero } from "./datos";

const ACCESO = "mesero_acceso";
const RENOVAR = "mesero_renovar";
/** Un turno largo. Después hay que volver a entrar. */
const TURNO = 60 * 60 * 16;

/** Actúa como el mesero, nunca con la clave secreta: la base decide qué puede hacer. */
function cliente(token?: string) {
  return createClient(variable("SUPABASE_URL"), variable("SUPABASE_PUBLISHABLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: token ? { Authorization: `Bearer ${token}` } : {}, fetch: (url, o) => fetch(url, { ...o, cache: "no-store" }) },
  });
}

// La página no puede leer estas cookies y solo viajan a /mesero.
const opciones = { path: "/mesero", httpOnly: true, sameSite: "strict", secure: SITIO.startsWith("https://") } as const;

async function guardar(s: Session) {
  const c = await cookies();
  // Vence un minuto antes que el permiso, para renovarlo a tiempo.
  c.set(ACCESO, s.access_token, { ...opciones, maxAge: Math.max(1, s.expires_in - 60) });
  c.set(RENOVAR, s.refresh_token, { ...opciones, maxAge: TURNO });
}
async function olvidar() {
  const c = await cookies();
  for (const n of [ACCESO, RENOVAR]) c.set(n, "", { ...opciones, maxAge: 0 });
}

export async function haySesion() {
  const c = await cookies();
  return { token: c.get(ACCESO)?.value, renovable: c.has(RENOVAR) };
}

/** Solo desde acciones y rutas: una página no puede guardar cookies. */
async function tokenVigente(renovarYa = false) {
  const c = await cookies();
  const actual = renovarYa ? undefined : c.get(ACCESO)?.value;
  if (actual) return actual;
  const renovar = c.get(RENOVAR)?.value;
  if (!renovar) return null;
  const { data, error } = await cliente().auth.refreshSession({ refresh_token: renovar });
  if (data.session) {
    await guardar(data.session);
    return data.session.access_token;
  }
  // Sin conexión no se pierde la sesión; si Supabase la rechazó, sí.
  if (error?.status && error.status >= 400 && error.status < 500 && error.status !== 429) {
    await olvidar();
    return null;
  }
  throw new Error("No se pudo renovar la sesión");
}

type Leido = { ok: true; estado: EstadoMesero } | FalloMesero;

function traducir(error: { code?: string; message: string }): FalloMesero {
  if (error.code === "PGRST202" || error.code === "42883") return falloMesero("no_activada");
  if (error.code?.startsWith("PGRST30")) return falloMesero("sin_sesion");
  return falloMesero(error.message);
}

export async function leerCon(token: string): Promise<Leido> {
  const { data, error } = await cliente(token).rpc("mesero_estado");
  return error ? traducir(error) : { ok: true, estado: data };
}

/** Si la base rechaza el permiso antes de su hora, se renueva y se intenta una vez más. */
async function conPermiso(tarea: (token: string) => Promise<Leido>): Promise<Leido> {
  const token = await tokenVigente();
  if (!token) return falloMesero("sin_sesion");
  const r = await tarea(token);
  if (r.ok || r.codigo !== "sin_sesion") return r;
  const nuevo = await tokenVigente(true);
  return nuevo ? tarea(nuevo) : r;
}

export const leerEstado = () => conPermiso(leerCon);

export const llamar = (funcion: string, args: object) => conPermiso(async (token) => {
  const { error } = await cliente(token).rpc(funcion, args);
  if (!error) return leerCon(token);
  console.error(funcion, error.code, error.message);
  return traducir(error);
});

export async function iniciar(correo: string, clave: string): Promise<Leido> {
  const { data, error } = await cliente().auth.signInWithPassword({ email: correo, password: clave });
  if (!data.session) {
    if (error?.status === 429) return { ok: false, codigo: "espera", mensaje: "Hubo muchos intentos. Espera unos minutos." };
    if (error?.status && error.status < 500) return { ok: false, codigo: "credenciales", mensaje: "El correo o la contraseña no coinciden." };
    return { ok: false, codigo: "conexion", mensaje: "No pudimos conectar. Intenta de nuevo." };
  }
  const r = await leerCon(data.session.access_token);
  if (r.ok) await guardar(data.session);
  return r;
}

export async function terminar() {
  const token = (await cookies()).get(ACCESO)?.value;
  await olvidar();
  if (token) await cliente().auth.admin.signOut(token, "local").catch(() => {});
}
