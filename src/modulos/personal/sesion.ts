import "server-only";
import { createClient, type Session } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { variable } from "@/lib/entorno";
import { SITIO } from "@/lib/sitio";
import type { Credenciales } from "./credenciales";
import type { Fallo, Leido, Zona } from "./resultado";

/** Un turno largo. Después hay que volver a entrar. */
const TURNO = 60 * 60 * 16;

const SIN_CONEXION: Fallo = { ok: false, codigo: "conexion", mensaje: "No pudimos conectar. Intenta de nuevo." };
const CLAVE_RECHAZADA: Record<string, Fallo> = {
  same_password: { ok: false, codigo: "clave_igual", mensaje: "Elige una distinta a la que te dieron." },
  weak_password: { ok: false, codigo: "clave_debil", mensaje: "Elige una contraseña más larga y difícil de adivinar." },
};

/** Actúa como la persona que entró, nunca con la clave secreta: la base decide qué puede hacer. */
export function cliente(token?: string) {
  return createClient(variable("SUPABASE_URL"), variable("SUPABASE_PUBLISHABLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: token ? { Authorization: `Bearer ${token}` } : {}, fetch: (url, o) => fetch(url, { ...o, cache: "no-store" }) },
  });
}

/** La sesión de una pantalla del personal. La base la lee con la función `<zona>_estado`. */
export function crearSesion<E>(zona: Zona, fallo: (codigo: string) => Fallo) {
  const [ACCESO, RENOVAR] = [`${zona}_acceso`, `${zona}_renovar`];
  // La página no puede leer estas cookies y solo viajan a su pantalla.
  const opciones = { path: `/${zona}`, httpOnly: true, sameSite: "strict", secure: SITIO.startsWith("https://") } as const;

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

  async function haySesion() {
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

  function traducir(error: { code?: string; message: string }): Fallo {
    if (error.code === "PGRST202" || error.code === "42883") return fallo("no_activada");
    if (error.code?.startsWith("PGRST30")) return fallo("sin_sesion");
    return fallo(error.message);
  }

  async function leerCon(token: string): Promise<Leido<E>> {
    const { data, error } = await cliente(token).rpc(`${zona}_estado`);
    return error ? traducir(error) : { ok: true, estado: data };
  }

  /** Si la base rechaza el permiso antes de su hora, se renueva y se intenta una vez más. */
  async function conPermiso<T extends { ok: true }>(tarea: (token: string) => Promise<T | Fallo>): Promise<T | Fallo> {
    const token = await tokenVigente();
    if (!token) return fallo("sin_sesion");
    const r = await tarea(token);
    if (r.ok || r.codigo !== "sin_sesion") return r;
    const nuevo = await tokenVigente(true);
    return nuevo ? tarea(nuevo) : r;
  }

  const leerEstado = () => conPermiso(leerCon);

  const llamar = (funcion: string, args: object) => conPermiso(async (token) => {
    const { error } = await cliente(token).rpc(funcion, args);
    if (!error) return leerCon(token);
    console.error(funcion, error.code, error.message);
    return traducir(error);
  });

  async function iniciar({ correo, clave, nueva }: Credenciales): Promise<Leido<E>> {
    const c = cliente();
    const { data, error } = await c.auth.signInWithPassword({ email: correo, password: clave });
    if (!data.session) {
      if (error?.status === 429) return { ok: false, codigo: "espera", mensaje: "Hubo muchos intentos. Espera unos minutos." };
      if (error?.status && error.status < 500) return { ok: false, codigo: "credenciales", mensaje: "El usuario o la contraseña no coinciden." };
      return SIN_CONEXION;
    }
    const token = data.session.access_token;
    const r = await leerCon(token);
    if (!r.ok) return r;
    const temporal = await cliente(token).rpc("clave_por_cambiar");
    // Sin su migración, nadie tiene contraseña temporal.
    if (temporal.error && temporal.error.code !== "PGRST202") return SIN_CONEXION;
    if (temporal.data) {
      if (!nueva) return fallo("clave_temporal");
      const cambio = await c.auth.updateUser({ password: nueva });
      if (cambio.error) return CLAVE_RECHAZADA[cambio.error.code ?? ""] ?? SIN_CONEXION;
      await cliente(token).rpc("clave_cambiada");
    }
    await guardar(data.session);
    return r;
  }

  async function terminar() {
    const token = (await cookies()).get(ACCESO)?.value;
    await olvidar();
    if (token) await cliente().auth.admin.signOut(token, "local").catch(() => {});
  }

  return { haySesion, leerCon, leerEstado, conPermiso, llamar, iniciar, terminar };
}
