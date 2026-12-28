"use client";

import { useAnimationControls } from "motion/react";
import * as m from "motion/react-m";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useRef } from "react";
import { pesos } from "@/lib/formato";
import { Boton } from "@/ui/boton";
import { Cantidad, Signo } from "@/ui/cantidad";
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
      <button type="button" onClick={abrir} className={`min-h-11 rounded-lg bg-white px-4 font-semibold whitespace-nowrap text-oscuro ${enPedido ? "" : "hidden lg:block"}`}>
        Mi pedido <m.span animate={contador} className="inline-block tabular-nums">{piezas}</m.span>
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
    <button type="button" onClick={abrir} data-resumen className="resumen fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-9 flex min-h-14 items-center justify-between rounded-xl bg-acento px-5 font-bold text-sobre-acento shadow-lg shadow-black/35 lg:hidden">
      <span>Ver pedido ({piezas})</span>
      <span className="tabular-nums">{pesos(subtotal)}</span>
    </button>
  );
}

export function PanelPedido({ aceptaPedidos }: { aceptaPedidos: boolean }) {
  const { panel, lineas, piezas, subtotal, hayAgotados, sugerencias } = usePedido();
  const cerrar = () => panel.current?.close();
  return (
    <dialog ref={panel} aria-labelledby="titulo-pedido" className="panel" onClick={(e) => e.target === e.currentTarget && cerrar()}>
      <header className="flex items-center justify-between px-5 pt-5 pb-3 md:px-8 md:pt-7">
        <h2 id="titulo-pedido" className="font-titulo text-3xl">Tu pedido</h2>
        <button type="button" onClick={cerrar} className="min-h-11 underline underline-offset-5">Cerrar</button>
      </header>
      {lineas.length === 0 ? (
        <div className="grid justify-items-start gap-5 px-5 pt-2 pb-8 md:px-8">
          <p className="text-lg">Todavía no agregas nada.</p>
          <Boton href="/#menu" onClick={cerrar}>Ver el menú</Boton>
        </div>
      ) : (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-2 pb-6 md:px-8">
            <ul className="grid gap-7">{lineas.map((l) => <Renglon key={l.id} linea={l} />)}</ul>
            {sugerencias.length > 0 && <Sugerencias productos={sugerencias} />}
          </div>
          <footer className="px-5 pt-4 pb-[max(20px,env(safe-area-inset-bottom))] shadow-[0_-12px_32px_-12px_rgb(28_25_23/.16)] md:px-8 md:pb-7">
            <p className="flex items-baseline justify-between text-[1.375rem] font-bold" data-total>
              <span>Total <span className="text-base font-normal text-suave">{piezas === 1 ? "1 platillo" : `${piezas} platillos`}</span></span>
              <span className="tabular-nums">{pesos(subtotal)}</span>
            </p>
            <div className="mt-3">
              {!aceptaPedidos ? (
                <p className="font-semibold">Por ahora no estamos recibiendo pedidos en línea.</p>
              ) : hayAgotados ? (
                <p className="font-semibold">Quita los platillos agotados para continuar.</p>
              ) : (
                <Boton href="/pedido" onClick={cerrar} className="w-full">Continuar</Boton>
              )}
            </div>
          </footer>
        </>
      )}
    </dialog>
  );
}

const Foto = ({ src, apagada = false, className }: { src: string | null; apagada?: boolean; className: string }) => (
  <div className={`relative shrink-0 overflow-hidden rounded-xl bg-niebla ${apagada ? "opacity-50 grayscale" : ""} ${className}`}>
    {src && <Image src={src} alt="" fill sizes="88px" quality={55} className="object-cover" />}
  </div>
);

function Renglon({ linea: l }: { linea: Linea }) {
  const { cambiar, anotar, panel } = usePedido();
  const alCambiar = (delta: number) => {
    cambiar(l.id, delta);
    // Al quitar el último, el botón desaparece: el foco pasa a Cerrar.
    if (l.cantidad + delta === 0) panel.current?.querySelector<HTMLElement>("header button")?.focus();
  };
  return (
    <li className="flex gap-4" data-renglon={l.nombre}>
      <Foto src={l.imagen_url} apagada={!l.disponible} className="size-22" />
      <div className="min-w-0 flex-1">
        <div className="flex justify-between gap-3 text-lg leading-tight font-bold">
          <span>{l.nombre}</span>
          <span className="tabular-nums">{l.disponible ? pesos(l.importe) : "Se agotó"}</span>
        </div>
        {l.disponible && l.cantidad > 1 && <p className="text-suave tabular-nums">{pesos(l.precio)} cada uno</p>}
        <div className="mt-2.5">
          {l.disponible ? (
            <Cantidad valor={l.cantidad} nombre={l.nombre} maximo={MAXIMO} onCambio={alCambiar} className="w-29 bg-niebla" />
          ) : (
            <button type="button" onClick={() => alCambiar(-l.cantidad)} className="h-11 rounded-lg bg-niebla px-5 font-semibold">Quitar</button>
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
    <section aria-labelledby="titulo-sugerencias" className="mt-8 rounded-2xl bg-papel p-4">
      <h3 id="titulo-sugerencias" className="mb-3 text-lg font-bold">¿Algo para acompañar?</h3>
      <ul className="grid gap-3">
        {productos.map((p) => (
          <li key={p.id} className="flex items-center gap-3">
            <Foto src={p.imagen_url} className="size-12" />
            <span className="min-w-0 flex-1 leading-tight font-semibold">{p.nombre}</span>
            <span className="tabular-nums">{pesos(p.precio)}</span>
            <button type="button" aria-label={`Agregar ${p.nombre}`} onClick={() => agregar(p.id)} className="grid size-11 place-items-center rounded-full bg-oscuro/8 hover:bg-oscuro/14"><Signo mas /></button>
          </li>
        ))}
      </ul>
    </section>
  );
}
