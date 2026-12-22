"use client";

import { pesos } from "@/lib/formato";
import { usePedido } from "@/modulos/pedido";
import type { EstadoPlatillo } from "./tipos";

/** Muestra el precio vigente aunque la página estática tenga uno anterior. */
export function Precio({ inicial }: { inicial: EstadoPlatillo }) {
  const p = usePedido().estadoDe(inicial.id) ?? inicial;
  return (
    <span className="tabular-nums">
      {pesos(p.precio)}
      {p.precio < p.precio_regular && (
        <s className="ml-2 text-[0.8em] font-normal opacity-75">
          <span className="sr-only">antes </span>
          {pesos(p.precio_regular)}
        </s>
      )}
    </span>
  );
}
