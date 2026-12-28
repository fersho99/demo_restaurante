"use client";

import { Acceso } from "@/modulos/personal/acceso";
import { entrar } from "./acciones";
import type { EstadoMostrador } from "./datos";
import { type Local, Pantalla } from "./pantalla";

export function AppMostrador({ local, dentro, inicial }: { local: Local; dentro: boolean; inicial: EstadoMostrador | null }) {
  return (
    <Acceso negocio={local.negocio} titulo="Entra al mostrador" dentro={dentro} inicial={inicial} entrar={entrar}>
      {(estado, alSalir) => <Pantalla local={local} inicial={estado} onSalir={alSalir} />}
    </Acceso>
  );
}
