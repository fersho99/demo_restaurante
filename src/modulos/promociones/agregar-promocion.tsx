"use client";

import { Precio } from "@/modulos/menu/precio";
import type { Platillo } from "@/modulos/menu/tipos";
import { Agregar, usePedido } from "@/modulos/pedido";
import { ACCION } from "@/ui/boton";

type Props = { platillo?: Platillo; /** Vacío si aplica hoy. */ cuando: string; conReservas: boolean };

/** Se agrega solo mientras la base aplica el descuento. Los demás días dice cuándo vuelve, en vez de desaparecer. */
export function AgregarPromocion({ platillo, cuando, conReservas }: Props) {
  const p = usePedido().estadoDe(platillo?.id ?? "") ?? platillo;
  if (platillo && p && p.precio < p.precio_regular) {
    return (
      <div className="flex items-center gap-7 pt-5 text-lg">
        <span className="font-titulo text-[2.1875rem] leading-none lg:text-5xl"><span className="sr-only">Precio de hoy: </span><Precio inicial={platillo} /></span>
        <Agregar platillo={platillo} enFoto />
      </div>
    );
  }
  if (!cuando) return null;
  return (
    <p className="pt-4 text-lg">
      <span className="font-bold">Hoy no aplica. Vuelve {cuando}.</span>
      {conReservas && <> <a href="#reservar" className={ACCION}>Reservar mesa</a></>}
    </p>
  );
}
