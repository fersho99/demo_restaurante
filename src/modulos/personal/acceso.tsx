"use client";

import { type ReactNode, useCallback, useState } from "react";
import { Entrada } from "./entrada";
import type { Resultado } from "./resultado";

type Props<E> = {
  negocio: string; titulo: string; dentro: boolean; inicial: E | null;
  entrar: (correo: string, clave: string) => Promise<Resultado<E>>;
  children: (inicial: E | null, alSalir: (motivo?: string) => void) => ReactNode;
};

/** Pide entrar y, ya dentro, muestra la pantalla. */
export function Acceso<E>({ negocio, titulo, dentro, inicial, entrar, children }: Props<E>) {
  const [sesion, setSesion] = useState(dentro ? { estado: inicial } : null);
  const [motivo, setMotivo] = useState("");
  const alSalir = useCallback((texto = "") => {
    setMotivo(texto);
    setSesion(null);
  }, []);
  if (sesion) return children(sesion.estado, alSalir);
  return <Entrada negocio={negocio} titulo={titulo} motivo={motivo} entrar={entrar} onEntrar={(estado) => { setMotivo(""); setSesion({ estado }); }} />;
}
