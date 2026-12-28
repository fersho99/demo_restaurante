"use client";

import { Acceso } from "@/modulos/personal/acceso";
import { entrar } from "./acciones";
import type { EstadoPanel } from "./datos";
import { Pantalla } from "./pantalla";

export function AppPanel({ negocio, dentro, inicial }: { negocio: string; dentro: boolean; inicial: EstadoPanel | null }) {
  return (
    <Acceso negocio={negocio} titulo="Entra al panel" dentro={dentro} inicial={inicial} entrar={entrar}>
      {(estado, alSalir) => <Pantalla negocio={negocio} inicial={estado} onSalir={alSalir} />}
    </Acceso>
  );
}
