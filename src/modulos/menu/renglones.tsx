import Image from "next/image";
import { Accion, type Pedir } from "./accion";
import { Atenuado } from "./atenuado";
import { Precio } from "./precio";
import type { Platillo } from "./tipos";

/** El nombre y el precio arriba; lo que lleva y cómo pedirlo, abajo. */
export function Texto({ platillo: p, grande = false, ...pedir }: Pedir & { platillo: Platillo; grande?: boolean }) {
  const letra = grande ? "text-[2.1875rem] leading-[1.02] lg:text-[3.75rem]" : "text-[1.4375rem] leading-[1.15] lg:text-[1.75rem]";
  return (
    <div className="grid min-w-0 flex-1 grid-cols-[1fr_auto] items-baseline gap-x-4">
      <Atenuado platillo={p} className="peer min-w-0"><h4 className={`font-titulo ${letra}`}>{p.nombre}</h4></Atenuado>
      <span className={`text-right font-titulo [&_s]:ml-0 [&_s]:block [&_s]:font-sans [&_s]:text-base ${letra}`}><Precio inicial={p} /></span>
      <p className={`mt-1 leading-snug text-pretty text-suave ${grande ? "lg:mt-3 lg:text-xl" : ""}`}>{p.descripcion}</p>
      <div className="-mt-1.5 justify-self-end"><Accion platillo={p} {...pedir} /></div>
    </div>
  );
}

/** Texto angosto y foto que sale por la orilla de la pantalla. En escritorio, una sí y una no cambian de lado. */
export function DeLado({ platillo: p, volteado = false, className = "", ...pedir }: Pedir & { platillo: Platillo; volteado?: boolean; className?: string }) {
  return (
    <div className={`grid grid-cols-[150px_1fr] gap-5 lg:grid-cols-2 lg:items-center lg:gap-16 ${className}`}>
      <div className={`pt-2 ${volteado ? "lg:order-last" : ""}`}>
        <Atenuado platillo={p}><h4 className="font-titulo text-[1.4375rem] leading-[1.15] lg:text-5xl lg:leading-[1.05]">{p.nombre}</h4></Atenuado>
        <p className="mt-3 hidden max-w-[36ch] text-xl leading-snug text-pretty text-suave lg:block">{p.descripcion}</p>
        <p className="mt-2.5 font-titulo text-[1.4375rem] leading-none lg:mt-6 lg:text-4xl"><Precio inicial={p} /></p>
        <div className="mt-1 lg:mt-3 lg:text-lg"><Accion platillo={p} {...pedir} /></div>
      </div>
      <Atenuado platillo={p} className={`relative -mr-5 h-57 overflow-hidden md:-mr-10 md:h-80 lg:h-[460px] ${volteado ? "lg:mr-0 lg:-ml-10" : ""}`}>
        <Image src={p.imagen_url!} alt={p.imagen_alt || p.nombre} fill quality={55} sizes="(min-width: 1024px) 50vw, 60vw" className="object-cover" />
      </Atenuado>
    </div>
  );
}

/**
 * Lista de carta. En celular, uno de cada tres lleva su foto de lado.
 * Con cursor, la foto de cada uno aparece junto al nombre al pasar encima.
 */
export function Renglones({ platillos, conFotos, ...pedir }: Pedir & { platillos: Platillo[]; conFotos: boolean }) {
  return (
    <ul className="grid gap-x-20 gap-y-6.5 lg:grid-cols-2 lg:gap-y-10">
      {platillos.map((p, i) => {
        const src = conFotos && p.imagen_url;
        const deLado = src && i % 3 === 0;
        return (
          <li key={p.id} className={`relative ${deLado ? "max-lg:not-first:mt-3 max-lg:mb-1" : ""}`}>
            {deLado && <DeLado platillo={p} {...pedir} className="lg:hidden" />}
            <div className={`${deLado ? "max-lg:hidden" : ""}`}>
              <div className="peer"><Texto platillo={p} {...pedir} /></div>
              {src && (
                <div aria-hidden className="pointer-events-none absolute top-1/2 left-[52%] z-1 hidden aspect-4/3 w-56 xl:w-72 -translate-y-1/2 overflow-hidden opacity-0 transition-opacity duration-200 peer-has-[h4:hover]:opacity-100 lg:pointer-fine:block">
                  <Image src={src} alt="" fill quality={55} sizes="288px" className="object-cover" />
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
