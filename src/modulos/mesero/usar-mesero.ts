"use client";

import { useCallback } from "react";
import { usePantalla } from "@/modulos/personal/usar-pantalla";
import { hacer } from "./acciones";
import type { Datos, EstadoMesero, Funcion } from "./datos";

export function useMesero(inicial: EstadoMesero | null, alSalir: (motivo?: string) => void) {
  const { mandar, ...resto } = usePantalla({ zona: "mesero", inicial, alSalir });
  const ejecutar = useCallback(<F extends Funcion>(funcion: F, datos: Datos<F>) => mandar(() => hacer(funcion, datos)), [mandar]);
  return { ...resto, ejecutar };
}
export type Mesero = ReturnType<typeof useMesero>;
