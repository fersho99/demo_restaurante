"use server";

import { revalidateTag } from "next/cache";
import { capacidades } from "@/config/versiones";
import { ETIQUETA_SITIO } from "@/lib/supabase";
import { credenciales, FALTAN } from "@/modulos/personal/credenciales";
import { obtenerNegocioActual } from "@/modulos/sucursal/consultas";
import { type Datos, esquemas, falloCocina, type Funcion, type ResultadoCocina } from "./datos";
import { iniciar, llamar, terminar } from "./sesion";

export async function entrar(correo: string, clave: string, nueva?: string): Promise<ResultadoCocina> {
  const r = credenciales.safeParse({ correo, clave, nueva });
  if (!r.success) return FALTAN;
  if (!capacidades((await obtenerNegocioActual()).version).pedidos) return falloCocina("no_activada");
  return iniciar(r.data);
}

export async function salirCocina() {
  await terminar();
}

/** Aquí se valida la forma; la base revisa quién llama y si el paso se puede dar. */
export async function hacer<F extends Funcion>(funcion: F, datos: Datos<F>): Promise<ResultadoCocina> {
  if (!Object.hasOwn(esquemas, funcion)) return falloCocina("datos_invalidos");
  const r = esquemas[funcion].safeParse(datos);
  if (!r.success) return falloCocina("datos_invalidos");
  const hecho = await llamar(funcion, r.data);
  // La portada guarda el menú: así muestra lo agotado sin depender del webhook.
  if (hecho.ok && funcion === "cocina_disponible") revalidateTag(ETIQUETA_SITIO, { expire: 0 });
  return hecho;
}
