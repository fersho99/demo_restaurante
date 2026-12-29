"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef } from "react";
import { ancla, pesos } from "@/lib/formato";
import { ACCION } from "@/ui/boton";
import { Cantidad } from "@/ui/cantidad";
import { BarraCategorias, clasesCategoria, useCategoriaActiva } from "@/ui/categorias";
import { Encabezado } from "./encabezado";
import type { Mesa, Producto } from "./usar-mesa";

type Props = { mesa: Mesa; puedePedir: boolean; onAgregar: (id: string) => void; onVer: (id: string) => void };

/** Cada categoría abre con una foto de orilla a orilla; después, dos platillos en texto y uno con foto de lado. */
export function CartaMesa({ mesa, puedePedir, onAgregar, onVer }: Props) {
  const categorias = useMemo(() => [...Map.groupBy(mesa.carta, (p) => p.categoria_nombre)], [mesa.carta]);
  return (
    <>
      <Encabezado titulo="Menú" mesa={mesa.estado.mesa}><Categorias nombres={categorias.map(([n]) => n)} /></Encabezado>
      <div className="mx-auto grid max-w-[1120px] gap-14 px-5 pt-3 md:px-10">
        {!puedePedir && <p className="-mb-4 text-lg leading-snug">Ve eligiendo. Podrás pedir desde aquí en cuanto tu mesero abra la mesa.</p>}
        {categorias.map(([nombre, lista], i) => (
          <section key={nombre} id={`carta-${ancla(nombre)}`} aria-label={nombre} className="scroll-mt-32">
            <h2 className={i ? "mb-4 text-lg font-bold" : "sr-only"}>{nombre}</h2>
            <ul className="grid gap-x-14 gap-y-6.5 md:grid-cols-2">
              {lista.map((p, i) => <Renglon key={p.id} producto={p} forma={!p.imagen_url || i % 3 ? "texto" : i ? "lado" : "grande"} cantidad={mesa.lineas.find((l) => l.id === p.id)?.cantidad ?? 0} puedePedir={puedePedir} onAgregar={onAgregar} onVer={onVer} onCambio={(d) => mesa.cambiarCantidad(p.id, d)} />)}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

type PropsRenglon = { producto: Producto; forma: "grande" | "lado" | "texto"; cantidad: number; puedePedir: boolean; onAgregar: (id: string) => void; onVer: (id: string) => void; onCambio: (delta: number) => void };

function Renglon({ producto: p, forma, cantidad, puedePedir, onAgregar, onVer, onCambio }: PropsRenglon) {
  const caja = useRef<HTMLDivElement>(null);
  const mover = useRef(false);
  // El botón se convierte en el selector: el foco se queda en el mismo lugar.
  useEffect(() => {
    if (!mover.current) return;
    mover.current = false;
    (caja.current?.querySelector<HTMLElement>("[data-mas]") ?? caja.current?.querySelector("button"))?.focus({ preventScroll: true });
  }, [cantidad]);
  const lado = forma === "lado";
  const grande = forma === "grande";
  const letra = `font-titulo ${grande ? "text-[2.1875rem] leading-[1.02]" : "text-[1.4375rem] leading-[1.15]"}`;
  const foto = p.imagen_url && forma !== "texto" && (
    <div className={`relative ${lado ? "order-last -mr-5 h-57 md:mr-0" : "-mx-5 mb-4.5 aspect-3/2 md:mx-0"}`}>
      <Image src={p.imagen_url} alt={p.imagen_alt || p.nombre} fill sizes="(min-width: 768px) 50vw, 100vw" quality={55} className={`object-cover ${p.disponible ? "" : "opacity-45 grayscale"}`} />
    </div>
  );
  const precio = (
    <p className={`tabular-nums ${letra} ${lado ? "mt-2.5" : "self-start text-right"}`}>
      {pesos(p.precio)}
      {p.precio < p.precio_regular && <s className="block font-sans text-base font-normal text-suave"><span className="sr-only">antes </span>{pesos(p.precio_regular)}</s>}
    </p>
  );
  const control = (
    <div ref={caja} className={`relative z-1 w-fit ${lado ? "mt-1" : "-mt-1.5 justify-self-end"}`}>
      {!p.disponible ? <span className="leading-11 text-suave">Agotado</span> : !puedePedir ? null : cantidad ? (
        <Cantidad valor={cantidad} nombre={p.nombre} maximo={50} onCambio={(d) => { mover.current = cantidad + d === 0; onCambio(d); }} className="text-acento" />
      ) : (
        <button type="button" aria-label={`Agregar ${p.nombre}`} onClick={() => { mover.current = true; onAgregar(p.id); }} className={ACCION}>Agregar</button>
      )}
    </div>
  );
  // Todo el renglón abre el platillo; los botones de cantidad quedan encima.
  const nombre = <h3 className={`min-w-0 self-start ${letra}`}><button type="button" aria-haspopup="dialog" onClick={() => onVer(p.id)} className={`text-left after:absolute after:inset-0 after:z-1 ${p.disponible ? "" : "text-suave"}`}>{p.nombre}</button></h3>;
  if (lado) return <li className="relative my-1 grid grid-cols-[150px_1fr] gap-5">{foto}<div className="pt-2">{nombre}{precio}{control}</div></li>;
  return (
    <li className={`relative ${grande ? "md:row-span-3" : ""}`}>
      {foto}
      <div className="grid grid-cols-[1fr_auto] items-baseline gap-x-4">
        {nombre}{precio}
        <p className="mt-1 leading-snug text-pretty text-suave">{p.descripcion}</p>
        {control}
      </div>
    </li>
  );
}

function Categorias({ nombres }: { nombres: string[] }) {
  const activa = useCategoriaActiva(nombres.map((n) => `carta-${ancla(n)}`));
  return (
    <BarraCategorias activa={activa} className="relative -mx-5 px-5 md:-mx-10 md:px-10">
      {nombres.map((n) => {
        const id = `carta-${ancla(n)}`;
        return <button key={n} type="button" aria-current={activa === id ? "true" : undefined} onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" })} className={clasesCategoria}>{n}</button>;
      })}
    </BarraCategorias>
  );
}
