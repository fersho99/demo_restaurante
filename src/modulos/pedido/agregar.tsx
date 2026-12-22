"use client";

import { useEffect, useRef } from "react";
import type { Platillo } from "@/modulos/menu/tipos";
import { Boton } from "@/ui/boton";
import { Cantidad } from "@/ui/cantidad";
import { MAXIMO } from "./carrito";
import { usePedido } from "./proveedor";

/** "Agregar" se convierte en el selector de cantidad, en el mismo lugar y del mismo tamaño. */
export function Agregar({ platillo, tono = "oscuro" }: { platillo: Pick<Platillo, "id" | "nombre" | "disponible">; tono?: "oscuro" | "acento" }) {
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

  if (!disponible) return <span className="leading-11 font-semibold opacity-75">Agotado</span>;
  const alCambiar = (delta: number) => {
    mantenerFoco.current = cantidad === 0 || cantidad + delta === 0;
    cambiar(platillo.id, delta);
  };
  return (
    <div ref={caja} className="w-26 min-[360px]:w-29">
      {cantidad ? (
        <Cantidad valor={cantidad} nombre={platillo.nombre} maximo={MAXIMO} onCambio={alCambiar} className="bg-acento text-sobre-acento" />
      ) : (
        <Boton tono={tono} aria-label={`Agregar ${platillo.nombre}`} onClick={() => alCambiar(1)} className="h-11 min-h-0! w-full px-0!">Agregar</Boton>
      )}
    </div>
  );
}
