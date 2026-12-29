"use client";

import { useAnimationControls } from "motion/react";
import * as m from "motion/react-m";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useRef } from "react";
import { pesos } from "@/lib/formato";
import { ACCION, Boton } from "@/ui/boton";
import { Cantidad } from "@/ui/cantidad";
import { MAXIMO } from "./carrito";
import { type Linea, type ProductoPedido, usePedido } from "./proveedor";

/** En celular su lugar lo toman los accesos: ahí el pedido vive en la barra de abajo, menos al llenar el formulario. */
export function BotonPedido({ children }: { children: ReactNode }) {
  const { piezas, abrir, aviso } = usePedido();
  const enPedido = usePathname().startsWith("/pedido");
  const contador = useAnimationControls();
  const previas = useRef(piezas);

  // Late cuando el visitante cambia su pedido; al recuperar un pedido guardado no hay aviso.
  useEffect(() => {
    if (aviso && piezas !== previas.current) void contador.start({ scale: [1, 1.4, 1], transition: { duration: 0.35 } });
    previas.current = piezas;
  }, [piezas, aviso, contador]);

  return (
    <>
      {!enPedido && children}
      <button type="button" onClick={abrir} className={`-mr-5 h-full bg-acento px-5 font-bold whitespace-nowrap text-sobre-acento hover:bg-acento-fuerte md:-mr-10 md:px-8 ${enPedido ? "" : "hidden lg:block"}`}>
        Mi pedido <m.span animate={contador} className="ml-1 inline-block tabular-nums">{piezas}</m.span>
      </button>
    </>
  );
}

/** En celular, el total queda a la vista mientras se elige. En el formulario taparía los campos. */
export function ResumenPedido() {
  const { piezas, subtotal, abrir } = usePedido();
  const enPedido = usePathname().startsWith("/pedido");
  if (!piezas || enPedido) return null;
  return (
    <Boton barra onClick={abrir} data-resumen className="resumen fixed inset-x-0 bottom-0 z-9 lg:hidden">
      <span>Ver mi pedido ({piezas})</span>
      <span className="tabular-nums">{pesos(subtotal)}</span>
    </Boton>
  );
}

export function PanelPedido({ aceptaPedidos }: { aceptaPedidos: boolean }) {
  const { panel, lineas, piezas, subtotal, hayAgotados, sugerencias } = usePedido();
  const cerrar = () => panel.current?.close();
  return (
    <dialog ref={panel} aria-labelledby="titulo-pedido" className="panel" onClick={(e) => e.target === e.currentTarget && cerrar()}>
      <header className="flex items-center justify-between px-5 pt-5 pb-3 md:px-8 md:pt-7">
        <h2 id="titulo-pedido" className="font-titulo text-[2.1875rem] leading-tight">Tu pedido</h2>
        <button type="button" onClick={cerrar} className={ACCION}>Cerrar</button>
      </header>
      {lineas.length === 0 ? (
        <div className="grid gap-6">
          <p className="px-5 text-lg md:px-8">Todavía no agregas nada.</p>
          <Boton barra href="/#menu" onClick={cerrar}>Ver el menú</Boton>
        </div>
      ) : (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-3 pb-8 md:px-8">
            <ul className="grid gap-8">{lineas.map((l) => <Renglon key={l.id} linea={l} />)}</ul>
            {sugerencias.length > 0 && <Sugerencias productos={sugerencias} />}
          </div>
          <footer className="pie">
            <p className="flex items-baseline justify-between text-[1.75rem] leading-tight font-bold" data-total>
              <span>Total <span className="text-base font-normal text-suave">{piezas === 1 ? "1 platillo" : `${piezas} platillos`}</span></span>
              <span className="tabular-nums">{pesos(subtotal)}</span>
            </p>
            {!aceptaPedidos ? (
              <p className="font-bold">Por ahora no estamos recibiendo pedidos en línea.</p>
            ) : hayAgotados ? (
              <p className="font-bold">Quita los platillos agotados para continuar.</p>
            ) : (
              <Boton barra href="/pedido" onClick={cerrar}>Continuar</Boton>
            )}
          </footer>
        </>
      )}
    </dialog>
  );
}

function Renglon({ linea: l }: { linea: Linea }) {
  const { cambiar, anotar, panel } = usePedido();
  const alCambiar = (delta: number) => {
    cambiar(l.id, delta);
    // Al quitar el último, el botón desaparece: el foco pasa a Cerrar.
    if (l.cantidad + delta === 0) panel.current?.querySelector<HTMLElement>("header button")?.focus();
  };
  return (
    <li className="flex gap-4" data-renglon={l.nombre}>
      <div className={`relative size-24 shrink-0 bg-niebla ${l.disponible ? "" : "opacity-50 grayscale"}`}>
        {l.imagen_url && <Image src={l.imagen_url} alt="" fill sizes="96px" quality={55} className="object-cover" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex justify-between gap-3 text-xl leading-tight font-bold">
          <span>{l.nombre}</span>
          <span className="tabular-nums">{l.disponible ? pesos(l.importe) : "Se agotó"}</span>
        </div>
        {l.disponible && l.cantidad > 1 && <p className="text-suave tabular-nums">{pesos(l.precio)} cada uno</p>}
        <div className="mt-1">
          {l.disponible ? (
            <Cantidad valor={l.cantidad} nombre={l.nombre} maximo={MAXIMO} onCambio={alCambiar} />
          ) : (
            <button type="button" onClick={() => alCambiar(-l.cantidad)} className={ACCION}>Quitar</button>
          )}
        </div>
        {l.disponible && (
          <details open={!!l.notas || undefined}>
            <summary className="w-fit leading-11 text-suave underline underline-offset-5">Nota para la cocina</summary>
            <input className="campo" aria-label={`Nota para ${l.nombre}`} placeholder="Sin cebolla" maxLength={200} defaultValue={l.notas} onBlur={(e) => e.target.value !== l.notas && anotar(l.id, e.target.value)} />
          </details>
        )}
      </div>
    </li>
  );
}

function Sugerencias({ productos }: { productos: ProductoPedido[] }) {
  const { cambiar, panel } = usePedido();
  const agregar = (id: string) => {
    cambiar(id, 1);
    // La sugerencia pasa a la lista y su botón desaparece.
    panel.current?.querySelector<HTMLElement>("header button")?.focus({ preventScroll: true });
  };
  return (
    <section aria-labelledby="titulo-sugerencias" className="mt-10">
      <h3 id="titulo-sugerencias" className="mb-1 text-xl font-bold">¿Algo para acompañar?</h3>
      <ul>
        {productos.map((p) => (
          <li key={p.id} className="flex min-h-13 items-center gap-4">
            <span className="min-w-0 flex-1 leading-tight">{p.nombre}</span>
            <span className="tabular-nums">{pesos(p.precio)}</span>
            <button type="button" aria-label={`Agregar ${p.nombre}`} onClick={() => agregar(p.id)} className={ACCION}>Agregar</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
