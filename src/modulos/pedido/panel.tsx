"use client";

import { useAnimationControls } from "motion/react";
import * as m from "motion/react-m";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { pesos } from "@/lib/formato";
import { Boton } from "@/ui/boton";
import { Cantidad } from "@/ui/cantidad";
import { MAXIMO } from "./carrito";
import { type Linea, usePedido } from "./proveedor";

export function BotonPedido() {
  const { piezas, abrir, aviso } = usePedido();
  const contador = useAnimationControls();
  const previas = useRef(piezas);

  // Late cuando el visitante cambia su pedido; al recuperar un pedido guardado no hay aviso.
  useEffect(() => {
    if (aviso && piezas !== previas.current) void contador.start({ scale: [1, 1.4, 1], transition: { duration: 0.35 } });
    previas.current = piezas;
  }, [piezas, aviso, contador]);

  return (
    <button type="button" onClick={abrir} className="min-h-11 rounded-[9px] bg-white px-3 font-semibold whitespace-nowrap text-oscuro min-[360px]:px-4">
      Mi pedido <m.span animate={contador} className="inline-block tabular-nums">{piezas}</m.span>
    </button>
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
  const { panel, lineas, subtotal, hayAgotados } = usePedido();
  const cerrar = () => panel.current?.close();
  return (
    <dialog ref={panel} aria-labelledby="titulo-pedido" className="panel" onClick={(e) => e.target === e.currentTarget && cerrar()}>
      <header className="mb-5 flex items-center justify-between">
        <h2 id="titulo-pedido" className="font-titulo text-3xl">Tu pedido</h2>
        <button type="button" onClick={cerrar} className="min-h-11 underline underline-offset-5">Cerrar</button>
      </header>
      {lineas.length === 0 ? (
        <p>Todavía no agregas nada.</p>
      ) : (
        <>
          <ul className="grid gap-5">{lineas.map((l) => <Renglon key={l.id} linea={l} />)}</ul>
          <p className="mt-7 mb-4 flex justify-between text-[1.375rem] font-bold" data-total>
            <span>Total</span>
            <span className="tabular-nums">{pesos(subtotal)}</span>
          </p>
          {!aceptaPedidos ? (
            <p className="font-semibold">Por ahora no estamos recibiendo pedidos en línea.</p>
          ) : hayAgotados ? (
            <p className="font-semibold">Quita los platillos agotados para continuar.</p>
          ) : (
            <Boton href="/pedido" onClick={cerrar} className="w-full">Continuar</Boton>
          )}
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
    <li className="grid grid-cols-[60px_1fr_108px] items-center gap-x-3.5 gap-y-1" data-renglon={l.nombre}>
      <div className={`relative size-15 overflow-hidden rounded-lg bg-niebla ${l.disponible ? "" : "grayscale"}`}>
        {l.imagen_url && <Image src={l.imagen_url} alt="" fill sizes="60px" quality={55} className="object-cover" />}
      </div>
      <div>
        <b className="block leading-tight">{l.nombre}</b>
        <span className="tabular-nums">{l.disponible ? pesos(l.importe) : "Se agotó"}</span>
      </div>
      {l.disponible ? (
        <Cantidad valor={l.cantidad} nombre={l.nombre} maximo={MAXIMO} onCambio={alCambiar} className="bg-niebla" />
      ) : (
        <button type="button" onClick={() => alCambiar(-l.cantidad)} className="h-11 rounded-lg bg-niebla font-semibold">Quitar</button>
      )}
      {l.disponible && (
        <details open={!!l.notas || undefined} className="col-start-2 col-end-4">
          <summary className="leading-11 underline underline-offset-5">Nota para la cocina</summary>
          <input className="campo" aria-label={`Nota para ${l.nombre}`} placeholder="Sin cebolla" maxLength={200} defaultValue={l.notas} onBlur={(e) => e.target.value !== l.notas && anotar(l.id, e.target.value)} />
        </details>
      )}
    </li>
  );
}
