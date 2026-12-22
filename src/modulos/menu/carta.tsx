import Image from "next/image";
import { ancla } from "@/lib/formato";
import { enlaceWhatsApp } from "@/lib/whatsapp";
import { Agregar } from "@/modulos/pedido";
import { Precio } from "./precio";
import type { Platillo } from "./tipos";

type Props = { platillos: Platillo[]; conFotos: boolean; conPedidos: boolean; whatsapp: string };

export function Carta({ platillos, conFotos, conPedidos, whatsapp }: Props) {
  const categorias = [...Map.groupBy(platillos, (p) => p.categoria_nombre)];
  return (
    <section id="menu" className="mx-auto max-w-[1440px] px-5 pt-18 pb-10 md:px-10 lg:pt-28">
      <h2 className="titulo-2">Menú</h2>
      <nav aria-label="Categorías" className="mt-3 mb-9 flex flex-wrap gap-x-5">
        {categorias.map(([nombre]) => (
          <a key={nombre} href={`#${ancla(nombre)}`} className="leading-11 underline underline-offset-6">{nombre}</a>
        ))}
      </nav>
      {categorias.map(([nombre, lista], i) => (
        <section key={nombre} id={ancla(nombre)} className="mb-13 lg:mb-20">
          <h3 className="mb-5 font-titulo text-[1.75rem] lg:mb-6 lg:text-4xl">{nombre}</h3>
          <ul className={`grid gap-6 md:gap-x-7 md:gap-y-10 ${columnas(conFotos, i === 0)}`}>
            {lista.map((p) => (
              <Fila key={p.id} platillo={p} conFoto={conFotos} grande={i === 0} conPedidos={conPedidos} whatsapp={whatsapp} />
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}

const columnas = (conFotos: boolean, primera: boolean) =>
  !conFotos || primera ? "md:grid-cols-2" : "md:grid-cols-2 lg:grid-cols-3";

function Fila({ platillo: p, conFoto, grande, conPedidos, whatsapp }: { platillo: Platillo; conFoto: boolean; grande: boolean; conPedidos: boolean; whatsapp: string }) {
  const foto = conFoto && p.imagen_url;
  return (
    <li className={`grid gap-x-4 gap-y-1 ${foto ? "grid-cols-[88px_1fr] min-[360px]:grid-cols-[116px_1fr] md:grid-cols-1 md:grid-rows-[auto_1fr_auto] md:gap-y-3.5" : ""}`}>
      {foto && (
        <div className={`relative row-span-2 h-33 overflow-hidden rounded-lg md:row-span-1 md:aspect-4/3 md:h-auto ${p.disponible ? "" : "opacity-60 grayscale"}`}>
          <Image
            src={foto}
            alt={p.imagen_alt || p.nombre}
            fill
            quality={55}
            sizes={`(min-width: 1024px) ${grande ? "50vw" : "33vw"}, (min-width: 768px) 50vw, 176px`}
            className="object-cover"
          />
        </div>
      )}
      <div>
        <h4 className="text-lg leading-tight font-bold md:text-[1.3125rem]">{p.nombre}</h4>
        <p className="mt-1 leading-snug text-pretty text-suave">{p.descripcion}</p>
      </div>
      <div className="flex items-center justify-between gap-2 self-end">
        <span className="text-lg font-bold"><Precio inicial={p} /></span>
        {conPedidos ? (
          <Agregar platillo={p} />
        ) : p.disponible ? (
          <a
            href={enlaceWhatsApp(whatsapp, `Hola, quiero pedir: ${p.nombre}.`)}
            target="_blank"
            rel="noopener"
            aria-label={`Pedir ${p.nombre} por WhatsApp`}
            className="grid h-11 place-items-center rounded-lg bg-oscuro px-5 font-semibold text-white"
          >
            Pedir
          </a>
        ) : (
          <span className="leading-11 font-semibold text-suave">Agotado</span>
        )}
      </div>
    </li>
  );
}
