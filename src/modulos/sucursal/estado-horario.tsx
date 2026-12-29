"use client";

import { useEffect, useState } from "react";
import { ahoraEn, estadoHorario, fechaEn, fechaLarga, type Horario, sumarDias } from "./horario";

/** Se calcula en el navegador porque la página es estática. */
export function EstadoHorario({ horarios, zona, cerrados }: { horarios: Horario[]; zona: string; cerrados?: string[] }) {
  const [texto, setTexto] = useState("\u00a0");
  useEffect(() => {
    const leer = () => setTexto(estadoHorario(horarios, zona, undefined, cerrados).texto);
    const inicio = setTimeout(leer);
    const reloj = setInterval(leer, 60_000);
    return () => {
      clearTimeout(inicio);
      clearInterval(reloj);
    };
  }, [horarios, zona, cerrados]);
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

/** Los días sueltos que no abre en el próximo mes. */
export function ProximosCierres({ cerrados, zona }: { cerrados: string[]; zona: string }) {
  const [hoy, setHoy] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setHoy(fechaEn(zona)));
    return () => clearTimeout(t);
  }, [zona]);
  const pronto = hoy ? cerrados.filter((f) => f >= hoy && f <= sumarDias(hoy, 30)) : [];
  if (!pronto.length) return null;
  return <p className="mt-2 max-w-[38ch] leading-snug font-bold">No abrimos el {new Intl.ListFormat("es-MX").format(pronto.map(fechaLarga))}.</p>;
}
