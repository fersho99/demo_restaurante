"use server";

import { z } from "zod";
import { capacidades } from "@/config/versiones";
import { obtenerNegocioActual } from "@/modulos/sucursal/consultas";
import { type Datos, esquemas, falloMesero, type Funcion, type ResultadoMesero } from "./datos";
import { iniciar, llamar, terminar } from "./sesion";

const credenciales = z.object({ correo: z.string().trim().toLowerCase().pipe(z.email().max(200)), clave: z.string().min(1).max(200) });

export async function entrar(correo: string, clave: string): Promise<ResultadoMesero> {
  const r = credenciales.safeParse({ correo, clave });
  if (!r.success) return { ok: false, codigo: "credenciales", mensaje: "Escribe tu correo y tu contraseña." };
  if (!capacidades((await obtenerNegocioActual()).version).mesas) return falloMesero("no_activada");
  return iniciar(r.data.correo, r.data.clave);
}

export async function salirMesero() {
  await terminar();
}

/** Una sola puerta para todas las acciones: aquí se valida la forma y la base revisa quién llama. */
export async function hacer<F extends Funcion>(funcion: F, datos: Datos<F>): Promise<ResultadoMesero> {
  if (!Object.hasOwn(esquemas, funcion)) return falloMesero("datos_invalidos");
  const r = esquemas[funcion].safeParse(datos);
  if (!r.success) return falloMesero("datos_invalidos");
  return llamar(funcion, r.data);
}
