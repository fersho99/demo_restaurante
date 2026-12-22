import { getImageProps } from "next/image";
import type { CSSProperties } from "react";
import type { Negocio } from "@/modulos/sucursal/consultas";
import { EstadoHorario } from "@/modulos/sucursal/estado-horario";
import type { Horario } from "@/modulos/sucursal/horario";
import { Boton } from "@/ui/boton";
import css from "./portada.module.css";

/** Direcciones de la misma foto en varios anchos, ya optimizadas por Next. */
function versiones(src: string, calidad: number) {
  const { srcSet = "" } = getImageProps({ src, alt: "", fill: true, sizes: "100vw", quality: calidad }).props;
  const lista = srcSet.split(", ").map((x) => x.split(" ") as [string, string]);
  return (ancho: number) => (lista.find(([, w]) => parseInt(w) >= ancho) ?? lista.at(-1)!)[0];
}

type Props = { negocio: Negocio; foto: string; horarios: Horario[] };

export function Portada({ negocio: n, foto, horarios }: Props) {
  const inicial = versiones(foto, 55);

  // El nombre llena el ancho: el tamaño sale de su palabra más larga y de la línea completa.
  const palabras = n.nombre.split(" ");
  const estilo = {
    "--ancho-palabra": Math.min(30, 155 / Math.max(...palabras.map((p) => p.length))),
    "--ancho-linea": Math.min(16, 180 / n.nombre.length),
  } as CSSProperties;

  return (
    <section id="inicio" aria-label={n.nombre} className={css.seccion} style={estilo}>
      <div className={css.foto}>
        <picture>
          <source media="(min-width: 900px)" srcSet={inicial(1920)} />
          <img src={inicial(1200)} alt={n.portada_alt} fetchPriority="high" decoding="async" />
        </picture>
      </div>
      <div className={css.sombra} />
      <div className={`${css.portada} absolute inset-x-0 bottom-0 px-5 pb-6 min-[900px]:grid min-[900px]:grid-cols-[1fr_auto] min-[900px]:items-end min-[900px]:gap-x-10 min-[900px]:gap-y-5 min-[900px]:px-10 min-[900px]:pb-9`}>
        <h1 className={`${css.titulo} font-titulo min-[900px]:col-span-full`}>
          {palabras.map((p, i) => <span key={i} className="block">{p} </span>)}
        </h1>
        <div className="my-4 text-lg leading-snug min-[900px]:my-0">
          <p className="max-w-[32ch] min-[900px]:max-w-none">{n.descripcion}</p>
          <p className="font-semibold text-acento-en-oscuro"><EstadoHorario horarios={horarios} zona={n.zona_horaria} /></p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Boton href="#menu" className="flex-1 px-4 whitespace-nowrap min-[900px]:flex-none min-[900px]:px-7">Ver el menú</Boton>
          <Boton href="#visita" tono="claro" className="flex-1 px-4 whitespace-nowrap min-[900px]:flex-none min-[900px]:px-7">Cómo llegar</Boton>
        </div>
      </div>
    </section>
  );
}
