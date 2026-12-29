import { ancla } from "@/lib/formato";
import type { Pedir } from "./accion";
import { Cortes } from "./cortes";
import { Pestanas } from "./pestanas";
import { Renglones } from "./renglones";
import type { Platillo } from "./tipos";

type Props = Pedir & { platillos: Platillo[]; conFotos: boolean; /** Ya se lucen en la portada: aquí no abren el menú otra vez. */ enPortada: string[] };

/** La primera categoría se luce con fotos grandes y las demás se leen como carta. La última, casi siempre bebidas, va sin fotos. */
export function Carta({ platillos, conFotos, enPortada, ...pedir }: Props) {
  const categorias = [...Map.groupBy(platillos, (p) => p.categoria_nombre)];
  const ultima = categorias.length > 2 ? categorias.length - 1 : -1;
  return (
    <section id="menu" className="mx-auto max-w-[1440px] px-5 pt-12 pb-14 md:px-10 lg:pt-24 lg:pb-24">
      <h2 className="titulo-2">Menú</h2>
      {categorias.length > 1 && <Pestanas categorias={categorias.map(([nombre]) => ({ id: ancla(nombre), nombre }))} />}
      <div className="grid gap-14 lg:gap-28">
        {categorias.map(([nombre, lista], i) => (
          <section key={nombre} id={ancla(nombre)} className="min-w-0 scroll-mt-17">
            <h3 className={`text-lg font-bold lg:mb-8 lg:h-auto lg:text-2xl lg:text-oscuro ${i ? "mb-5" : /* En celular ya lo dice la barra, justo arriba. */ "mb-1 h-px overflow-hidden text-transparent"}`}>{nombre}</h3>
            {conFotos && i === 0 ? (
              <Cortes platillos={lista.toSorted((a, b) => Number(enPortada.includes(a.id)) - Number(enPortada.includes(b.id)))} {...pedir} />
            ) : (
              <Renglones platillos={lista} conFotos={conFotos && i !== ultima} {...pedir} />
            )}
          </section>
        ))}
      </div>
    </section>
  );
}
