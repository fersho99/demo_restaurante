"use client";

import { Precio } from "@/modulos/menu/precio";
import type { Platillo } from "@/modulos/menu/tipos";
import { Agregar, usePedido } from "@/modulos/pedido";

/** Solo aparece mientras la base aplica el descuento: nadie agrega a precio normal desde un anuncio de promoción. */
export function AgregarPromocion({ platillo }: { platillo: Platillo }) {
  const p = usePedido().estadoDe(platillo.id) ?? platillo;
  if (p.precio >= p.precio_regular) return null;
  return (
    <div className="mt-auto flex items-center justify-between gap-5 pt-7">
      <span className="text-2xl font-semibold"><span className="sr-only">Precio de hoy: </span><Precio inicial={platillo} /></span>
      <Agregar platillo={platillo} tono="acento" />
    </div>
  );
}
