import Image from "next/image";
import type { Platillo } from "@/modulos/menu/tipos";
import { AgregarPromocion } from "./agregar-promocion";
import type { Promocion } from "./consultas";

type Props = { promociones: (Promocion & { cuando: string })[]; platillos: Platillo[]; conReservas: boolean };

/** Todas sobre una misma foto: la primera que tenga imagen propia o, si ninguna tiene, la del platillo de hoy. */
export function Promociones({ promociones, platillos, conReservas }: Props) {
  if (!promociones.length) return null;
  const platilloDe = (promo?: Promocion) => platillos.find((p) => p.id === promo?.platillo_id);
  const conFoto = promociones.find((p) => p.imagen_url);
  const suplente = platilloDe(promociones[0]);
  const foto = conFoto?.imagen_url
    ? { src: conFoto.imagen_url, alt: conFoto.imagen_alt }
    : suplente?.imagen_url && { src: suplente.imagen_url, alt: suplente.imagen_alt || suplente.nombre };
  return (
    <section id="promociones" aria-labelledby="titulo-promociones" className="relative overflow-hidden bg-stone-950 text-white">
      {foto && <Image src={foto.src} alt={foto.alt} fill quality={55} sizes="(max-width: 767px) 200vw, 100vw" className="object-cover object-[76%_50%]" />}
      <div className="absolute inset-0 bg-linear-to-r from-stone-950/92 via-stone-950/80 to-stone-950/55" />
      <div className="relative mx-auto max-w-[1440px] px-5 py-16 md:px-10 lg:py-32">
        <h2 id="titulo-promociones" className="text-xl font-semibold">Promociones</h2>
        <ul className="mt-6 grid gap-12 md:grid-cols-[1.35fr_1fr] md:gap-16 lg:mt-8">
          {promociones.map((promo, i) => {
            const platillo = platilloDe(promo);
            return (
              <li key={promo.id} className="flex flex-col items-start">
                <h3 className={`font-titulo leading-[1.02] ${i ? "text-[clamp(1.875rem,3.4vw,3rem)] md:mt-auto" : "text-[clamp(2.75rem,6.4vw,6rem)]"}`}>{promo.titulo}</h3>
                <p className="mt-3 text-lg">{promo.descripcion}</p>
                <AgregarPromocion platillo={platillo} cuando={promo.cuando} conReservas={conReservas} />
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
