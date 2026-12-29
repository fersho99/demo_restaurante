import Image from "next/image";
import type { Platillo } from "@/modulos/menu/tipos";
import { AgregarPromocion } from "./agregar-promocion";
import type { Promocion } from "./consultas";

type Props = { promociones: (Promocion & { cuando: string })[]; platillos: Platillo[]; conReservas: boolean };

/** Con una sola foto: la primera que tenga imagen propia o, si ninguna tiene, la del platillo de hoy. */
export function Promociones({ promociones, platillos, conReservas }: Props) {
  if (!promociones.length) return null;
  const platilloDe = (promo?: Promocion) => platillos.find((p) => p.id === promo?.platillo_id);
  const conFoto = promociones.find((p) => p.imagen_url);
  const suplente = platilloDe(promociones[0]);
  const foto = conFoto?.imagen_url
    ? { src: conFoto.imagen_url, alt: conFoto.imagen_alt }
    : suplente?.imagen_url && { src: suplente.imagen_url, alt: suplente.imagen_alt || suplente.nombre };
  return (
    <section id="promociones" aria-labelledby="titulo-promociones" className="grid bg-acento text-sobre-acento lg:grid-cols-[1.25fr_1fr]">
      {foto && (
        <div className="relative h-[58vw] md:h-[46vw] lg:order-last lg:h-auto lg:min-h-[680px]">
          <Image src={foto.src} alt={foto.alt} fill quality={55} sizes="(min-width: 1024px) 45vw, 100vw" className="object-cover object-[76%_50%]" />
        </div>
      )}
      <div className="px-5 pt-9 pb-12 md:px-10 lg:py-24">
        <h2 id="titulo-promociones" className="text-lg font-bold lg:text-2xl">Promociones</h2>
        <ul className="mt-5 grid gap-10 lg:mt-8 lg:gap-16">
          {promociones.map((promo, i) => (
            <li key={promo.id}>
              <h3 className={`font-titulo leading-[1] ${i ? "text-[1.875rem] lg:text-5xl" : "text-[clamp(2.75rem,6.4vw,6rem)]"}`}>{promo.titulo}</h3>
              <p className="mt-3 max-w-[40ch] text-lg leading-snug lg:text-xl">{promo.descripcion}</p>
              <AgregarPromocion platillo={platilloDe(promo)} cuando={promo.cuando} conReservas={conReservas} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
