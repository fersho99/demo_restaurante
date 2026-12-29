import Image from "next/image";
import type { Pedir } from "./accion";
import { Atenuado } from "./atenuado";
import { DeLado, Texto } from "./renglones";
import type { Platillo } from "./tipos";

/** Los platillos de la casa: el primero con foto de orilla a orilla; después, dos en texto y uno con foto de lado. */
export function Cortes({ platillos, ...pedir }: Pedir & { platillos: Platillo[] }) {
  return (
    <ul className="grid gap-x-20 gap-y-6.5 lg:grid-cols-2 lg:gap-y-16">
      {platillos.map((p, i) => {
        if (i === 0 && p.imagen_url) {
          return (
            <li key={p.id} className="lg:col-span-2 lg:grid lg:grid-cols-[1.5fr_1fr] lg:items-end lg:gap-14">
              <Atenuado platillo={p} className="relative -mx-5 mb-4.5 aspect-3/2 overflow-hidden md:-mx-10 lg:mr-0 lg:mb-0">
                <Image src={p.imagen_url} alt={p.imagen_alt || p.nombre} fill quality={55} sizes="(min-width: 1024px) 60vw, 100vw" className="object-cover" />
              </Atenuado>
              <Texto platillo={p} grande {...pedir} />
            </li>
          );
        }
        if (i && i % 3 === 0 && p.imagen_url) {
          return <li key={p.id} className="max-lg:mt-1 lg:col-span-2"><DeLado platillo={p} volteado={i % 2 === 0} {...pedir} /></li>;
        }
        return <li key={p.id}><Texto platillo={p} {...pedir} /></li>;
      })}
    </ul>
  );
}
