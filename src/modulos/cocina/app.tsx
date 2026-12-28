"use client";

import { useCallback, useState } from "react";
import { Entrada } from "@/modulos/personal/entrada";
import { entrar } from "./acciones";
import type { EstadoCocina } from "./datos";
import { Pantalla } from "./pantalla";

export function AppCocina({ negocio, dentro, inicial }: { negocio: string; dentro: boolean; inicial: EstadoCocina | null }) {
  const [sesion, setSesion] = useState(dentro ? { estado: inicial } : null);
  const [motivo, setMotivo] = useState("");
  const alSalir = useCallback((texto = "") => {
    setMotivo(texto);
    setSesion(null);
  }, []);
  if (sesion) return <Pantalla inicial={sesion.estado} onSalir={alSalir} />;
  return <Entrada negocio={negocio} titulo="Entra a la cocina" motivo={motivo} entrar={entrar} onEntrar={(estado) => { setMotivo(""); setSesion({ estado }); }} />;
}
