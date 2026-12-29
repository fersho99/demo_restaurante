"use server";

import { capacidades } from "@/config/versiones";
import { credenciales, FALTAN } from "@/modulos/personal/credenciales";
import { obtenerNegocioActual } from "@/modulos/sucursal/consultas";
import { type Accion, esquemaAccion, falloPanel, type ResultadoPanel } from "./datos";
import { iniciar, llamar, terminar } from "./sesion";

export async function entrar(correo: string, clave: string): Promise<ResultadoPanel> {
  const r = credenciales.safeParse({ correo, clave });
  if (!r.success) return FALTAN;
  if (!capacidades((await obtenerNegocioActual()).version).mesas) return falloPanel("no_activada");
  return iniciar(r.data.correo, r.data.clave);
}

export async function salirPanel() {
  await terminar();
}

/** Aquí se valida la forma; la base revisa que sea el dueño. */
export async function hacer(accion: Accion): Promise<ResultadoPanel> {
  const r = esquemaAccion.safeParse(accion);
  if (!r.success) return falloPanel("datos_invalidos");
  const a = r.data;
  if (a.tipo === "mesa") return llamar("panel_guardar_mesa", { datos: a.datos });
  return a.tipo === "cobro" ? llamar("panel_cobro", { p_mesero: a.mesero }) : llamar("panel_apartar", { p_minutos: a.minutos });
}
