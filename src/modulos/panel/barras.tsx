"use client";

import { useState } from "react";
import { pesos } from "@/lib/formato";

export type Barra = { id: string; corto: string; largo: string; venta: number };

/** Una sola pregunta por gráfica. La barra mayor va marcada; las demás dicen su venta al tocarlas. */
export function Barras({ pregunta, columna, datos }: { pregunta: string; columna: string; datos: Barra[] }) {
  const [tocada, setTocada] = useState<string>();
  const mayor = datos.reduce<Barra | undefined>((m, d) => (d.venta > (m?.venta ?? 0) ? d : m), undefined);
  const vista = datos.find((d) => d.id === tocada) ?? mayor;
  return (
    <section>
      <h2 className="text-2xl leading-tight font-bold">{pregunta}</h2>
      {!mayor ? <p className="mt-3 text-lg text-suave">Todavía no hay ventas.</p> : (
        <>
          <p className="mt-1.5 text-lg first-letter:uppercase" aria-live="off">{vista!.largo}: <strong className="tabular-nums">{pesos(vista!.venta)}</strong></p>
          <ol aria-hidden className="mt-4 flex h-52 items-stretch border-b border-oscuro/25 sm:h-60" onPointerLeave={() => setTocada(undefined)}>
            {datos.map((d) => (
              <li key={d.id} onPointerEnter={() => setTocada(d.id)} onPointerDown={() => setTocada(d.id)} className="flex min-w-0 flex-1 items-end justify-center">
                <span className={`block w-[62%] max-w-16 rounded-t ${d === mayor ? "bg-acento" : "bg-oscuro"} ${tocada && tocada !== d.id ? "opacity-55" : ""}`} style={{ height: `${(d.venta / mayor.venta) * 100}%`, minHeight: d.venta ? 3 : 0 }} />
              </li>
            ))}
          </ol>
          <ol aria-hidden className="flex pt-2 text-sm text-suave sm:text-base">
            {datos.map((d, i) => <li key={d.id} className={`min-w-0 flex-1 text-center whitespace-nowrap ${datos.length > 9 && i % 2 ? "max-sm:invisible" : ""}`}>{d.corto}</li>)}
          </ol>
          <details className="mt-2">
            <summary className="w-fit leading-11 text-suave underline underline-offset-5">Ver en tabla</summary>
            <table className="w-full max-w-sm text-left tabular-nums">
              <thead><tr className="text-suave"><th scope="col" className="py-1.5 font-normal">{columna}</th><th scope="col" className="py-1.5 text-right font-normal">Vendido</th></tr></thead>
              <tbody>{datos.map((d) => <tr key={d.id}><th scope="row" className="py-1.5 font-normal first-letter:uppercase">{d.largo}</th><td className="py-1.5 text-right">{pesos(d.venta)}</td></tr>)}</tbody>
            </table>
          </details>
        </>
      )}
    </section>
  );
}
