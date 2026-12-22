"use client";

import * as m from "motion/react-m";
import { useEffect, useRef } from "react";
import type { Platillo } from "@/modulos/menu/tipos";
import { clasesBoton } from "@/ui/boton";
import { Cantidad, Signo } from "@/ui/cantidad";
import { MAXIMO } from "./carrito";
import { usePedido } from "./proveedor";

type Props = { platillo: Pick<Platillo, "id" | "nombre" | "disponible">; tono?: "oscuro" | "acento"; compacta?: boolean };

/** "Agregar" se convierte en el selector de cantidad, en el mismo lugar. Compacta es solo un círculo con "+". */
export function Agregar({ platillo, tono = "oscuro", compacta = false }: Props) {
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
    <div ref={caja} className={compacta ? (cantidad ? "w-24" : "") : "w-26 min-[360px]:w-29"}>
      {cantidad ? (
        <Cantidad valor={cantidad} nombre={platillo.nombre} maximo={MAXIMO} onCambio={alCambiar} className="w-full bg-acento text-sobre-acento" />
      ) : (
        <m.button
          type="button"
          whileTap={{ scale: 0.94 }}
          aria-label={`Agregar ${platillo.nombre}`}
          onClick={() => alCambiar(1)}
          className={compacta ? "grid size-11 place-items-center rounded-full bg-oscuro text-white hover:bg-oscuro-claro" : `${clasesBoton(tono)} h-11 min-h-0! w-full px-0!`}
        >
          {compacta ? <Signo mas /> : "Agregar"}
        </m.button>
      )}
    </div>
  );
}
