"use client";

import * as m from "motion/react-m";
import { useEffect, useRef, useState } from "react";

/** Se queda bajo la barra mientras se recorre el menú y marca la categoría que se está viendo. */
export function Pestanas({ categorias }: { categorias: { id: string; nombre: string }[] }) {
  const [activa, setActiva] = useState(categorias[0]?.id);
  const barra = useRef<HTMLElement>(null);

  useEffect(() => {
    // La activa es la última que ya pasó de la parte alta de la pantalla.
    const marcar = () => {
      const limite = innerHeight * 0.4;
      const vista = categorias.findLast(({ id }) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < limite);
      setActiva((vista ?? categorias[0])?.id);
    };
    marcar();
    addEventListener("scroll", marcar, { passive: true });
    return () => removeEventListener("scroll", marcar);
  }, [categorias]);

  // Con muchas categorías la barra se desliza: la activa siempre queda a la vista.
  useEffect(() => {
    const b = barra.current;
    const e = b?.querySelector<HTMLElement>("[aria-current]");
    if (b && e) b.scrollTo({ left: e.offsetLeft - (b.clientWidth - e.offsetWidth) / 2, behavior: "smooth" });
  }, [activa]);

  return (
    <m.nav ref={barra} layoutScroll layoutRoot aria-label="Categorías" className="sticky top-16.5 z-5 -mx-5 mt-5 mb-8 flex overflow-x-auto bg-papel/80 px-5 py-2 md:gap-1 backdrop-blur-md [scrollbar-width:none] md:-mx-10 md:px-10 lg:top-18 lg:mb-12">
      {categorias.map(({ id, nombre }) => (
        <a
          key={id}
          href={`#${id}`}
          aria-current={activa === id ? "true" : undefined}
          className={`relative shrink-0 rounded-full px-3.5 leading-11 md:px-4 font-semibold whitespace-nowrap transition-colors duration-200 ${activa === id ? "text-white" : "text-suave hover:text-oscuro"}`}
        >
          {activa === id && <m.span layoutId="categoria-activa" className="absolute inset-0 rounded-full bg-oscuro" transition={{ type: "spring", duration: 0.45, bounce: 0.12 }} />}
          <span className="relative">{nombre}</span>
        </a>
      ))}
    </m.nav>
  );
}
