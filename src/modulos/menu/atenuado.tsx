"use client";

import type { ReactNode } from "react";
import { usePedido } from "@/modulos/pedido";
import type { EstadoPlatillo } from "./tipos";

/** Baja la opacidad de un platillo agotado, aunque se agote con la página abierta. */
export function Atenuado({ platillo, className = "", children }: { platillo: EstadoPlatillo; className?: string; children: ReactNode }) {
  const disponible = (usePedido().estadoDe(platillo.id) ?? platillo).disponible;
  return <div className={`${className} transition-opacity ${disponible ? "" : "opacity-50"}`}>{children}</div>;
}
