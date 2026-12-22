"use client";

import { useEffect, useState } from "react";
import { ahoraEn, estadoHorario, type Horario } from "./horario";

/** Se calcula en el navegador porque la página es estática. */
export function EstadoHorario({ horarios, zona }: { horarios: Horario[]; zona: string }) {
  const [texto, setTexto] = useState("\u00a0");
  useEffect(() => {
    const leer = () => setTexto(estadoHorario(horarios, zona).texto);
    const inicio = setTimeout(leer);
    const reloj = setInterval(leer, 60_000);
    return () => {
      clearTimeout(inicio);
      clearInterval(reloj);
    };
  }, [horarios, zona]);
  return <>{texto}</>;
}

export function TablaHorario({ grupos, zona }: { grupos: { dias: number[]; nombre: string; horas: string }[]; zona: string }) {
  const [hoy, setHoy] = useState<number>();
  useEffect(() => {
    const t = setTimeout(() => setHoy(ahoraEn(zona).dia));
    return () => clearTimeout(t);
  }, [zona]);
  return (
    <table>
      <caption className="sr-only">Horario</caption>
      <tbody>
        {grupos.map((g) => (
          <tr key={g.nombre} className={hoy !== undefined && g.dias.includes(hoy) ? "font-bold" : ""}>
            <th scope="row" className="py-1 pr-7 text-left font-[inherit]">{g.nombre}</th>
            <td className="py-1 tabular-nums">{g.horas}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
