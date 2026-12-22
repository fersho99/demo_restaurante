import Image from "next/image";
import { Elemento, Grupo } from "@/ui/movimiento";
import { Accion, type Pedir } from "./accion";
import { Atenuado } from "./atenuado";
import { Precio } from "./precio";
import type { Platillo } from "./tipos";

const FOTO = "object-cover duration-500 ease-out motion-safe:transition-[scale] motion-safe:group-hover:scale-105";

/** Los dos primeros en grande; los demás, en tarjetas horizontales. */
export function Cortes({ platillos, ...pedir }: Pedir & { platillos: Platillo[] }) {
  const resto = platillos.slice(2);
  return (
    <>
      <Grupo className="grid gap-12 md:grid-cols-2 md:gap-x-8 lg:gap-x-12">
        {platillos.slice(0, 2).map((p) => (
          <Elemento key={p.id} className="group flex flex-col">
            {p.imagen_url && (
              <Atenuado platillo={p} className="relative aspect-4/3 overflow-hidden rounded-2xl shadow-profunda md:aspect-4/5 lg:aspect-square">
                <Image src={p.imagen_url} alt={p.imagen_alt || p.nombre} fill quality={55} sizes="(min-width: 768px) 60vw, 100vw" className={FOTO} />
              </Atenuado>
            )}
            <h4 className="mt-6 font-titulo text-[1.625rem] leading-tight lg:mt-8 lg:text-4xl">{p.nombre}</h4>
            <p className="mt-2 mb-4 max-w-[46ch] leading-snug text-pretty text-suave lg:text-lg">{p.descripcion}</p>
            <div className="mt-auto flex items-center justify-between gap-4">
              <span className="text-2xl font-bold"><Precio inicial={p} /></span>
              <Accion platillo={p} {...pedir} />
            </div>
          </Elemento>
        ))}
      </Grupo>
      {resto.length > 0 && (
        <Grupo className="mt-14 grid gap-5 lg:mt-20 lg:grid-cols-2 lg:gap-8">
          {resto.map((p) => (
            <Elemento key={p.id} className="group grid grid-cols-[96px_1fr] items-center gap-4 rounded-2xl bg-white p-3 shadow-suave sm:grid-cols-[148px_1fr] sm:gap-6 sm:p-4">
              {p.imagen_url && (
                <Atenuado platillo={p} className="relative aspect-square self-start overflow-hidden rounded-xl">
                  <Image src={p.imagen_url} alt={p.imagen_alt || p.nombre} fill quality={55} sizes="200px" className={FOTO} />
                </Atenuado>
              )}
              <div className={p.imagen_url ? "" : "col-span-full"}>
                <h4 className="text-lg leading-tight font-bold lg:text-xl">{p.nombre}</h4>
                <p className="mt-1 mb-3 leading-snug text-pretty text-suave">{p.descripcion}</p>
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <span className="text-lg font-bold"><Precio inicial={p} /></span>
                  <Accion platillo={p} {...pedir} />
                </div>
              </div>
            </Elemento>
          ))}
        </Grupo>
      )}
    </>
  );
}
