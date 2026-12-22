import Image from "next/image";
import type { Platillo } from "@/modulos/menu/tipos";
import { AgregarPromocion } from "./agregar-promocion";
import type { Promocion } from "./consultas";

/** La de hoy llena la pantalla, con su foto o la del platillo; las demás se leen debajo. */
export function Promociones({ promociones, platillos }: { promociones: Promocion[]; platillos: Platillo[] }) {
  const principal = promociones[0];
  if (!principal) return null;
  const suPlatillo = platillos.find((p) => p.id === principal.platillo_id);
  const foto = principal.imagen_url
    ? { src: principal.imagen_url, alt: principal.imagen_alt }
    : suPlatillo?.imagen_url && { src: suPlatillo.imagen_url, alt: suPlatillo.imagen_alt || suPlatillo.nombre };
  return (
    <section id="promociones" aria-label="Promociones" className="relative grid min-h-[88svh] items-end overflow-hidden bg-oscuro text-white">
      {foto && (
        <div className="llama absolute inset-x-0 -inset-y-[8%]">
          <Image src={foto.src} alt={foto.alt} fill quality={55} sizes="(max-width: 767px) 160vw, 100vw" className="object-cover object-[76%_50%]" />
        </div>
      )}
      <div className="absolute inset-0 bg-linear-to-t from-oscuro/95 from-10% via-oscuro/60 via-45% to-transparent to-75%" />
      <div className="relative grid gap-9 px-5 pb-10 md:px-10 lg:pb-16">
        {promociones.map((promo, i) => {
          const platillo = platillos.find((p) => p.id === promo.platillo_id);
          return (
            <div key={promo.id} className={i ? "flex flex-wrap items-center justify-between gap-x-8 gap-y-3 lg:justify-start" : ""}>
              <div>
                <h2 className={i ? "font-titulo text-2xl" : "font-titulo text-[clamp(2.5rem,7vw,6.5rem)] leading-none"}>{promo.titulo}</h2>
                <p className={i ? "" : "mt-3.5 mb-5 text-lg"}>{promo.descripcion}</p>
              </div>
              {platillo && <AgregarPromocion platillo={platillo} conPrecio={!i} />}
            </div>
          );
        })}
      </div>
    </section>
  );
}
