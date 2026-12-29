"use server";

import { capacidades } from "@/config/versiones";
import { credenciales, FALTAN } from "@/modulos/personal/credenciales";
import { obtenerNegocioActual } from "@/modulos/sucursal/consultas";
import { type Datos, esquemas, falloMostrador, type Funcion, type ResultadoMostrador } from "./datos";
import { iniciar, llamar, terminar } from "./sesion";

export async function entrar(correo: string, clave: string, nueva?: string): Promise<ResultadoMostrador> {
  const r = credenciales.safeParse({ correo, clave, nueva });
  if (!r.success) return FALTAN;
  if (!capacidades((await obtenerNegocioActual()).version).mesas) return falloMostrador("no_activada");
  return iniciar(r.data);
}

export async function salirMostrador() {
  await terminar();
}

/** Aquí se valida la forma; la base revisa quién llama y si el paso se puede dar. */
export async function hacer<F extends Funcion>(funcion: F, datos: Datos<F>): Promise<ResultadoMostrador> {
  if (!Object.hasOwn(esquemas, funcion)) return falloMostrador("datos_invalidos");
  const r = esquemas[funcion].safeParse(datos);
  if (!r.success) return falloMostrador("datos_invalidos");
  return llamar(funcion, r.data);
}
