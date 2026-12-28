"use client";

import { useCallback, useState } from "react";
import { Entrada } from "@/modulos/personal/entrada";
import { entrar } from "./acciones";
import type { EstadoMesero } from "./datos";
import type { ProductoMesero } from "./hojas";
import { Pantalla } from "./pantalla";

type Props = { negocio: string; dentro: boolean; inicial: EstadoMesero | null; productos: ProductoMesero[] };

export function AppMesero({ negocio, dentro, inicial, productos }: Props) {
  const [sesion, setSesion] = useState(dentro ? { estado: inicial } : null);
  const [motivo, setMotivo] = useState("");
  const alSalir = useCallback((texto = "") => {
    setMotivo(texto);
    setSesion(null);
  }, []);
  if (sesion) return <Pantalla inicial={sesion.estado} productos={productos} onSalir={alSalir} />;
  return <Entrada negocio={negocio} titulo="Entra a tus mesas" entrar={entrar} motivo={motivo} onEntrar={(estado) => { setMotivo(""); setSesion({ estado }); }} />;
}
