"use server";

import { capacidades } from "@/config/versiones";
import { credenciales, FALTAN } from "@/modulos/personal/credenciales";
import { obtenerNegocioActual } from "@/modulos/sucursal/consultas";
import { type Datos, esquemas, falloMesero, type Funcion, type ResultadoMesero } from "./datos";
import { iniciar, llamar, terminar } from "./sesion";

export async function entrar(correo: string, clave: string, nueva?: string): Promise<ResultadoMesero> {
  const r = credenciales.safeParse({ correo, clave, nueva });
  if (!r.success) return FALTAN;
  if (!capacidades((await obtenerNegocioActual()).version).mesas) return falloMesero("no_activada");
  return iniciar(r.data);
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
