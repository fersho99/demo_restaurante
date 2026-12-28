import { ancla } from "@/lib/formato";
import type { Pedir } from "./accion";
import { Cortes } from "./cortes";
import { Pestanas } from "./pestanas";
import { Renglones } from "./renglones";
import type { Platillo } from "./tipos";

type Props = Pedir & { platillos: Platillo[]; conFotos: boolean; /** Ya se lucen en la portada: aquí no abren el menú otra vez. */ enPortada: string[] };

/** La primera categoría se luce con fotos grandes, la última va compacta y las de en medio se leen como carta. */
export function Carta({ platillos, conFotos, enPortada, ...pedir }: Props) {
  const categorias = [...Map.groupBy(platillos, (p) => p.categoria_nombre)];
  const ultima = categorias.length > 2 ? categorias.length - 1 : -1;
  return (
    <section id="menu" className="mx-auto max-w-[1440px] px-5 pt-14 pb-14 md:px-10 lg:pt-28 lg:pb-24">
      <h2 className="titulo-2">Menú</h2>
      {categorias.length > 1 && <Pestanas categorias={categorias.map(([nombre]) => ({ id: ancla(nombre), nombre }))} />}
      <div className="grid gap-14 lg:gap-24">
        {categorias.map(([nombre, lista], i) => (
          <section key={nombre} id={ancla(nombre)} className="min-w-0 scroll-mt-17">
            <h3 className="mb-5 font-titulo text-[1.75rem] lg:mb-8 lg:text-4xl">{nombre}</h3>
            {conFotos && i === 0 ? (
              <Cortes platillos={lista.toSorted((a, b) => Number(enPortada.includes(a.id)) - Number(enPortada.includes(b.id)))} {...pedir} />
            ) : (
              <Renglones platillos={lista} foto={!conFotos ? null : i === ultima ? "redonda" : "flotante"} {...pedir} />
            )}
          </section>
        ))}
      </div>
    </section>
  );
}
