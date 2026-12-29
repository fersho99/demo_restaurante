"use client";

import { BarraCategorias, clasesCategoria, useCategoriaActiva } from "@/ui/categorias";

/** Se queda bajo la barra mientras se recorre el menú y marca la categoría que se está viendo. */
export function Pestanas({ categorias }: { categorias: { id: string; nombre: string }[] }) {
  const activa = useCategoriaActiva(categorias.map((c) => c.id));
  return (
    <BarraCategorias activa={activa} className="sticky top-14 z-5 -mx-5 mt-3 mb-4 bg-white px-5 text-[1.0625rem] md:-mx-10 md:gap-8 md:px-10 lg:top-16 lg:mb-10 lg:text-xl">
      {categorias.map(({ id, nombre }) => <a key={id} href={`#${id}`} aria-current={activa === id ? "true" : undefined} className={clasesCategoria}>{nombre}</a>)}
    </BarraCategorias>
  );
}
