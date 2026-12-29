"use client";

import { useEffect, useRef } from "react";
import type { Platillo } from "@/modulos/menu/tipos";
import { ACCION } from "@/ui/boton";
import { Cantidad } from "@/ui/cantidad";
import { MAXIMO } from "./carrito";
import { usePedido } from "./proveedor";

type Props = { platillo: Pick<Platillo, "id" | "nombre" | "disponible">; /** Sobre una foto oscura va en blanco. */ enFoto?: boolean };

/** "Agregar" se convierte en el selector de cantidad, en el mismo lugar. */
export function Agregar({ platillo, enFoto = false }: Props) {
  const { cantidadDe, cambiar, estadoDe } = usePedido();
  const caja = useRef<HTMLDivElement>(null);
  const mantenerFoco = useRef(false);
  const cantidad = cantidadDe(platillo.id);
  const disponible = estadoDe(platillo.id)?.disponible ?? platillo.disponible;

  useEffect(() => {
    if (!mantenerFoco.current) return;
    mantenerFoco.current = false;
    (caja.current?.querySelector<HTMLElement>("[data-mas]") ?? caja.current?.querySelector("button"))?.focus({ preventScroll: true });
  }, [cantidad]);

  if (!disponible) return <span className={`leading-11 ${enFoto ? "" : "text-suave"}`}>Agotado</span>;
  const alCambiar = (delta: number) => {
    mantenerFoco.current = cantidad === 0 || cantidad + delta === 0;
    cambiar(platillo.id, delta);
  };
  return (
    <div ref={caja}>
      {cantidad ? (
        <Cantidad valor={cantidad} nombre={platillo.nombre} maximo={MAXIMO} onCambio={alCambiar} className={enFoto ? "" : "text-acento"} />
      ) : (
        <button type="button" aria-label={`Agregar ${platillo.nombre}`} onClick={() => alCambiar(1)} className={ACCION}>Agregar</button>
      )}
    </div>
  );
}
