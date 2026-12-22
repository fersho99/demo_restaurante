"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { ancla, pesos } from "@/lib/formato";
import { Cantidad, Signo } from "@/ui/cantidad";
import { Encabezado } from "./encabezado";
import type { Mesa, Producto } from "./usar-mesa";

type Props = { mesa: Mesa; puedePedir: boolean; onAgregar: (id: string) => void; onVer: (id: string) => void };

/** Menú en lista, para leerlo y pedir con el pulgar. */
export function CartaMesa({ mesa, puedePedir, onAgregar, onVer }: Props) {
  const categorias = useMemo(() => [...Map.groupBy(mesa.carta, (p) => p.categoria_nombre)], [mesa.carta]);
  return (
    <>
      <Encabezado titulo="Menú" mesa={mesa.estado.mesa}><Categorias nombres={categorias.map(([n]) => n)} /></Encabezado>
      <div className="mx-auto grid max-w-[1120px] gap-12 px-5 pt-6 md:px-10">
        {!puedePedir && <p className="-mb-4 rounded-xl bg-niebla p-4">Ve eligiendo. Podrás pedir desde aquí en cuanto tu mesero abra la mesa.</p>}
        {categorias.map(([nombre, lista]) => (
          <section key={nombre} id={`carta-${ancla(nombre)}`} aria-label={nombre} className="scroll-mt-34">
            <h2 className="mb-5 font-titulo text-[1.75rem] leading-tight">{nombre}</h2>
            <ul className="grid gap-x-14 gap-y-7 md:grid-cols-2">
              {lista.map((p) => <Renglon key={p.id} producto={p} cantidad={mesa.lineas.find((l) => l.id === p.id)?.cantidad ?? 0} puedePedir={puedePedir} onAgregar={onAgregar} onVer={onVer} onCambio={(d) => mesa.cambiarCantidad(p.id, d)} />)}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

function Renglon({ producto: p, cantidad, puedePedir, onAgregar, onVer, onCambio }: { producto: Producto; cantidad: number; puedePedir: boolean; onAgregar: (id: string) => void; onVer: (id: string) => void; onCambio: (delta: number) => void }) {
  const caja = useRef<HTMLDivElement>(null);
  const mover = useRef(false);
  // El botón se convierte en el selector: el foco se queda en el mismo lugar.
  useEffect(() => {
    if (!mover.current) return;
    mover.current = false;
    (caja.current?.querySelector<HTMLElement>("[data-mas]") ?? caja.current?.querySelector("button"))?.focus({ preventScroll: true });
  }, [cantidad]);
  const control = puedePedir && p.disponible;
  return (
    <li className="relative flex gap-4">
      <div className="min-w-0 flex-1">
        {/* Todo el renglón abre el platillo; los botones de cantidad quedan encima. */}
        <h3 className="text-lg leading-tight font-bold"><button type="button" aria-haspopup="dialog" onClick={() => onVer(p.id)} className="text-left after:absolute after:inset-0 after:rounded-2xl">{p.nombre}</button></h3>
        <p className="mt-1 line-clamp-2 leading-snug text-suave">{p.descripcion}</p>
        <p className="mt-1.5 font-bold tabular-nums">
          {p.disponible ? pesos(p.precio) : "Agotado"}
          {p.disponible && p.precio < p.precio_regular && <s className="ml-2 font-normal text-suave"><span className="sr-only">antes </span>{pesos(p.precio_regular)}</s>}
        </p>
      </div>
      <div ref={caja} className={`relative w-28 shrink-0 ${p.imagen_url ? "h-28" : "h-11"}`}>
        {p.imagen_url && <Image src={p.imagen_url} alt={p.imagen_alt || p.nombre} fill sizes="112px" quality={55} className={`rounded-2xl object-cover ${p.disponible ? "" : "opacity-45 grayscale"}`} />}
        {control && (cantidad ? (
          <Cantidad valor={cantidad} nombre={p.nombre} maximo={50} onCambio={(d) => { mover.current = cantidad + d === 0; onCambio(d); }} className="absolute inset-x-0 bottom-0 z-1 bg-acento text-sobre-acento shadow-suave" />
        ) : (
          <button type="button" aria-label={`Agregar ${p.nombre}`} onClick={() => { mover.current = true; onAgregar(p.id); }} className="absolute right-0 bottom-0 z-1 grid size-11 place-items-center rounded-full bg-white text-oscuro shadow-[0_2px_10px_rgb(28_25_23/.35)] transition-[scale] duration-150 active:scale-90">
            <Signo mas />
          </button>
        ))}
      </div>
    </li>
  );
}

function Categorias({ nombres }: { nombres: string[] }) {
  const [activa, setActiva] = useState(nombres[0]);
  const barra = useRef<HTMLElement>(null);
  const llave = nombres.join("|");
  useEffect(() => {
    const lista = llave.split("|");
    const marcar = () => setActiva(lista.findLast((n) => (document.getElementById(`carta-${ancla(n)}`)?.getBoundingClientRect().top ?? Infinity) < innerHeight * 0.4) ?? lista[0]);
    addEventListener("scroll", marcar, { passive: true });
    return () => removeEventListener("scroll", marcar);
  }, [llave]);
  useEffect(() => {
    const e = barra.current?.querySelector<HTMLElement>("[aria-current]");
    if (e) barra.current!.scrollTo({ left: e.offsetLeft - (barra.current!.clientWidth - e.offsetWidth) / 2, behavior: "smooth" });
  }, [activa]);
  return (
    <nav ref={barra} aria-label="Categorías" className="relative -mx-5 flex overflow-x-auto px-3 pb-2 [scrollbar-width:none] md:-mx-10 md:px-7">
      {nombres.map((n) => (
        <button key={n} type="button" aria-current={activa === n ? "true" : undefined} onClick={() => document.getElementById(`carta-${ancla(n)}`)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" })} className={`shrink-0 rounded-full px-3.5 leading-11 font-semibold whitespace-nowrap transition-colors duration-200 ${activa === n ? "bg-oscuro text-white" : "text-suave"}`}>{n}</button>
      ))}
    </nav>
  );
}
