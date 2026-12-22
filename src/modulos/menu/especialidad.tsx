import Image from "next/image";
import { Aparece } from "@/ui/movimiento";
import { Agregar } from "@/modulos/pedido";
import { Precio } from "./precio";
import type { Platillo } from "./tipos";

/** El primer platillo destacado, en un solo anuncio entre la portada y el menú. */
export function Especialidad({ platillos }: { platillos: Platillo[] }) {
  const [p] = platillos.filter((x) => x.destacado && x.disponible && x.imagen_url).sort((a, b) => a.destacado_orden - b.destacado_orden);
  if (!p?.imagen_url) return null;
  return (
    <section id="especialidad" aria-labelledby="titulo-especialidad" className="mx-auto max-w-[1440px] px-5 pt-14 md:px-10 lg:pt-24">
      <Aparece className="group grid items-center overflow-hidden rounded-3xl bg-white shadow-suave md:grid-cols-[1.25fr_1fr]">
        <div className="relative aspect-4/3 overflow-hidden md:h-full md:min-h-[400px] md:w-full lg:min-h-[480px]">
          <Image src={p.imagen_url} alt={p.imagen_alt || p.nombre} fill quality={55} sizes="(min-width: 768px) 56vw, 100vw" className="object-cover duration-500 ease-out motion-safe:transition-[scale] motion-safe:group-hover:scale-105" />
        </div>
        <div className="p-6 sm:p-8 lg:p-14">
          <p className="font-semibold text-cobre">Especialidad de la casa</p>
          <h2 id="titulo-especialidad" className="mt-2 font-titulo text-[clamp(2rem,4.2vw,3.75rem)] leading-[1.05]">{p.nombre}</h2>
          <p className="mt-4 mb-7 max-w-[40ch] text-lg leading-snug text-pretty text-suave">{p.descripcion}</p>
          <div className="flex items-center gap-6">
            <span className="text-2xl font-bold"><Precio inicial={p} /></span>
            <Agregar platillo={p} />
          </div>
        </div>
      </Aparece>
    </section>
  );
}
