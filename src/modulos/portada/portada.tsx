import { getImageProps } from "next/image";
import type { CSSProperties } from "react";
import { Precio } from "@/modulos/menu/precio";
import type { Platillo } from "@/modulos/menu/tipos";
import { Agregar } from "@/modulos/pedido";
import type { Negocio } from "@/modulos/sucursal/consultas";
import { EstadoHorario } from "@/modulos/sucursal/estado-horario";
import type { Horario } from "@/modulos/sucursal/horario";
import { Boton } from "@/ui/boton";
import type { Parada } from "./encuadre";
import css from "./portada.module.css";
import { Recorrido } from "./recorrido";

/** Direcciones de la misma foto en varios anchos, ya optimizadas por Next. */
function versiones(src: string, calidad: number) {
  const { srcSet = "" } = getImageProps({ src, alt: "", fill: true, sizes: "100vw", quality: calidad }).props;
  const lista = srcSet.split(", ").map((x) => x.split(" ") as [string, string]);
  return (ancho: number) => (lista.find(([, w]) => parseInt(w) >= ancho) ?? lista.at(-1)!)[0];
}

type Props = { negocio: Negocio; foto: string; platillos: Platillo[]; horarios: Horario[]; conReservas: boolean };

/** Con dos o más platillos ubicados en la foto, la recorre. Si no, es una portada fija. */
export function Portada({ negocio: n, foto, platillos, horarios, conReservas }: Props) {
  const ubicados = platillos
    .filter((p) => p.destacado && p.disponible && p.foco_x !== null && p.foco_y !== null && p.foco_ancho !== null)
    .sort((a, b) => a.destacado_orden - b.destacado_orden);
  const destacados = ubicados.length > 1 ? ubicados : [];
  const paradas = destacados.map<Parada>((p, i) => ({ x: p.foco_x!, y: p.foco_y!, ancho: p.foco_ancho!, lado: i % 2 ? "izq" : "der" }));
  const inicial = versiones(foto, 55);
  const detalle = versiones(foto, 70);

  // El nombre llena el ancho: el tamaño sale de su palabra más larga y de la línea completa.
  const palabras = n.nombre.split(" ");
  const estilo = {
    "--paradas": paradas.length,
    "--ancho-palabra": Math.min(30, 155 / Math.max(...palabras.map((p) => p.length))),
    "--ancho-linea": Math.min(16, 180 / n.nombre.length),
  } as CSSProperties;

  return (
    <section id="inicio" aria-label={n.nombre} className={`${css.seccion} ${paradas.length ? css.recorrido : ""}`} style={estilo}>
      <div className={css.cuadro} data-cuadro>
        <div className={css.foto} data-foto>
          <picture>
            <source media="(min-width: 900px)" srcSet={inicial(1920)} />
            <img src={inicial(1200)} alt={n.portada_alt} fetchPriority="high" decoding="async" />
          </picture>
        </div>
        <div className={`${css.sombra} ${css.inicio}`} data-sombra="inicio" />
        <div className={`${css.sombra} ${css.izq}`} data-sombra="izq" />
        <div className={`${css.sombra} ${css.der}`} data-sombra="der" />
        <div data-portada className={`${css.portada} absolute inset-x-0 bottom-0 px-5 pb-6 min-[900px]:grid min-[900px]:grid-cols-[1fr_auto] min-[900px]:items-end min-[900px]:gap-x-10 min-[900px]:gap-y-5 min-[900px]:px-10 min-[900px]:pb-9`}>
          <h1 className={`${css.titulo} font-titulo min-[900px]:col-span-full`}>
            {palabras.map((p, i) => <span key={i} className="block">{p} </span>)}
          </h1>
          <div className="my-4 text-lg leading-snug min-[900px]:my-0">
            <p className="max-w-[32ch] min-[900px]:max-w-none">{n.descripcion}</p>
            <p className="font-semibold text-acento-en-oscuro"><EstadoHorario horarios={horarios} zona={n.zona_horaria} /></p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Boton href="#menu" className="flex-1 px-4 whitespace-nowrap min-[900px]:flex-none min-[900px]:px-7">Ver el menú</Boton>
            <Boton href={conReservas ? "#reservar" : "#visita"} tono="claro" className="flex-1 px-4 whitespace-nowrap min-[900px]:flex-none min-[900px]:px-7">{conReservas ? "Reservar mesa" : "Cómo llegar"}</Boton>
          </div>
        </div>
        {destacados.map((p, i) => (
          <article key={p.id} data-plato={i} className={`${css.plato} ${i % 2 ? "" : css.platoDer}`}>
            <h2 className="font-titulo text-[clamp(2rem,5.2vw,4.75rem)] leading-none text-balance">{p.nombre}</h2>
            <p className="mt-3 mb-4 max-w-[36ch] text-lg leading-snug">{p.descripcion}</p>
            <div className="flex items-center gap-5">
              <span className="text-[1.625rem] font-semibold"><Precio inicial={p} /></span>
              <Agregar platillo={p} tono="acento" />
            </div>
          </article>
        ))}
        {paradas.length > 0 && <Recorrido paradas={paradas} detalle={{ celular: detalle(2048), escritorio: detalle(3840) }} />}
      </div>
    </section>
  );
}
