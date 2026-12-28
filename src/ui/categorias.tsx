"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

/** La categoría que se está viendo: la última que ya pasó de la parte alta de la pantalla. */
export function useCategoriaActiva(ids: string[]) {
  const llave = ids.join("|");
  const [activa, setActiva] = useState(ids[0]);
  useEffect(() => {
    const lista = llave.split("|");
    const marcar = () => setActiva(lista.findLast((id) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < innerHeight * 0.4) ?? lista[0]);
    marcar();
    addEventListener("scroll", marcar, { passive: true });
    return () => removeEventListener("scroll", marcar);
  }, [llave]);
  return activa;
}

export const clasesCategoria = "shrink-0 leading-11 font-semibold whitespace-nowrap text-suave decoration-acento decoration-3 underline-offset-8 hover:text-oscuro aria-[current]:text-oscuro aria-[current]:underline";

/** Con muchas categorías la barra se desliza: la activa siempre queda a la vista. */
export function BarraCategorias({ activa, className, children }: { activa?: string; className: string; children: ReactNode }) {
  const barra = useRef<HTMLElement>(null);
  useEffect(() => {
    const b = barra.current;
    const e = b?.querySelector<HTMLElement>("[aria-current]");
    if (b && e) b.scrollTo({ left: e.offsetLeft - (b.clientWidth - e.offsetWidth) / 2, behavior: "smooth" });
  }, [activa]);
  return <nav ref={barra} aria-label="Categorías" className={`flex gap-6 overflow-x-auto [scrollbar-width:none] ${className}`}>{children}</nav>;
}
