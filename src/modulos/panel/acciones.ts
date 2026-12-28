"use server";

import { capacidades } from "@/config/versiones";
import { credenciales, FALTAN } from "@/modulos/personal/credenciales";
import { obtenerNegocioActual } from "@/modulos/sucursal/consultas";
import { falloPanel, type ResultadoPanel } from "./datos";
import { iniciar, terminar } from "./sesion";

export async function entrar(correo: string, clave: string): Promise<ResultadoPanel> {
  const r = credenciales.safeParse({ correo, clave });
  if (!r.success) return FALTAN;
  if (!capacidades((await obtenerNegocioActual()).version).mesas) return falloPanel("no_activada");
  return iniciar(r.data.correo, r.data.clave);
}

export async function salirPanel() {
  await terminar();
}
