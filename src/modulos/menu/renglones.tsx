import Image from "next/image";
import { Elemento, Grupo } from "@/ui/movimiento";
import { Accion, type Pedir } from "./accion";
import { Atenuado } from "./atenuado";
import { Precio } from "./precio";
import type { Platillo } from "./tipos";

/**
 * Lista de carta. En "flotante" la foto aparece junto al nombre al pasar el cursor;
 * donde no hay cursor se ve en miniatura. En "redonda" siempre es un círculo pequeño.
 */
export function Renglones({ platillos, foto, ...pedir }: Pedir & { platillos: Platillo[]; foto: "flotante" | "redonda" | null }) {
  const redonda = foto === "redonda";
  return (
    <Grupo className={redonda ? "grid gap-x-16 gap-y-6 md:grid-cols-2" : "divide-y divide-oscuro/10"}>
      {platillos.map((p) => {
        const src = foto && p.imagen_url;
        const alt = p.imagen_alt || p.nombre;
        return (
          <Elemento key={p.id} className={`flex items-center gap-3 ${redonda ? "" : "py-4 lg:py-6"}`}>
            <Atenuado platillo={p} className="relative flex min-w-0 flex-1 items-center gap-3.5">
              {src && (
                <div className={`relative size-12 shrink-0 overflow-hidden ${redonda ? "rounded-full" : "rounded-lg lg:pointer-fine:hidden"}`}>
                  <Image src={src} alt={alt} fill quality={55} sizes="64px" className="object-cover" />
                </div>
              )}
              <div className="peer min-w-0">
                <h4 className={`leading-tight ${redonda || !foto ? "text-lg font-bold" : "text-lg font-bold lg:font-titulo lg:text-[1.75rem] lg:font-normal"}`}>{p.nombre}</h4>
                <p className="mt-0.5 leading-snug text-pretty text-suave">{p.descripcion}</p>
              </div>
              {src && !redonda && (
                <div aria-hidden className="pointer-events-none absolute top-1/2 left-[46%] z-1 hidden aspect-4/3 w-64 -translate-y-1/2 scale-90 overflow-hidden rounded-xl opacity-0 shadow-profunda transition-[opacity,scale] duration-250 ease-out peer-hover:scale-100 peer-hover:opacity-100 motion-reduce:scale-100 lg:pointer-fine:block">
                  <Image src={src} alt="" fill quality={55} sizes="256px" className="object-cover" />
                </div>
              )}
              <span className="ml-auto text-right text-lg font-bold lg:text-xl"><Precio inicial={p} /></span>
            </Atenuado>
            <div className={`flex shrink-0 justify-end ${pedir.conPedidos ? "lg:w-24" : ""}`}><Accion platillo={p} compacta {...pedir} /></div>
          </Elemento>
        );
      })}
    </Grupo>
  );
}
