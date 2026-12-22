import Image from "next/image";
import type { Platillo } from "@/modulos/menu/tipos";
import { Elemento, Grupo } from "@/ui/movimiento";
import { AgregarPromocion } from "./agregar-promocion";
import type { Promocion } from "./consultas";

/** Todas sobre una misma foto: la primera que tenga imagen propia o, si ninguna tiene, la del platillo de hoy. */
export function Promociones({ promociones, platillos }: { promociones: Promocion[]; platillos: Platillo[] }) {
  if (!promociones.length) return null;
  const platilloDe = (promo?: Promocion) => platillos.find((p) => p.id === promo?.platillo_id);
  const conFoto = promociones.find((p) => p.imagen_url);
  const suplente = platilloDe(promociones[0]);
  const foto = conFoto?.imagen_url
    ? { src: conFoto.imagen_url, alt: conFoto.imagen_alt }
    : suplente?.imagen_url && { src: suplente.imagen_url, alt: suplente.imagen_alt || suplente.nombre };
  return (
    <section id="promociones" aria-labelledby="titulo-promociones" className="relative overflow-hidden bg-stone-950 text-white">
      {foto && (
        <div className="llama absolute inset-x-0 -inset-y-[8%]">
          <Image src={foto.src} alt={foto.alt} fill quality={55} sizes="(max-width: 767px) 200vw, 100vw" className="object-cover object-[76%_50%]" />
        </div>
      )}
      <div className="absolute inset-0 bg-linear-to-r from-stone-950/90 via-stone-950/75 to-stone-950/50" />
      <div className="relative mx-auto max-w-[1440px] px-5 py-20 md:px-10 lg:py-36">
        <h2 id="titulo-promociones" className="titulo-2">Promociones</h2>
        <Grupo className="mt-8 grid gap-5 md:grid-cols-2 lg:mt-12 lg:gap-8">
          {promociones.map((promo) => {
            const platillo = platilloDe(promo);
            return (
              <Elemento key={promo.id} className="flex flex-col rounded-2xl border border-white/15 bg-white/10 p-6 backdrop-blur-md lg:p-10">
                <h3 className="font-titulo text-[clamp(2rem,4vw,3.5rem)] leading-[1.05]">{promo.titulo}</h3>
                <p className="mt-3 text-lg">{promo.descripcion}</p>
                {platillo && <AgregarPromocion platillo={platillo} />}
              </Elemento>
            );
          })}
        </Grupo>
      </div>
    </section>
  );
}
