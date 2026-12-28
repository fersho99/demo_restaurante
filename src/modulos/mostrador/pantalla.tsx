"use client";

import { type ReactNode, useCallback, useEffect, useState } from "react";
import { cambiarSonido, useAlertas, useSonido } from "@/modulos/personal/sonido";
import { usePantalla } from "@/modulos/personal/usar-pantalla";
import type { Horario } from "@/modulos/sucursal/horario";
import { Hoja } from "@/ui/hoja";
import { hacer, salirMostrador } from "./acciones";
import { ParteCaja } from "./caja";
import type { Datos, EstadoMostrador, Funcion, ResultadoMostrador } from "./datos";
import { ENLACE, SUAVE } from "./piezas";
import { ParteRecepcion } from "./recepcion";
import { seAlargan } from "./sala";

export type Local = { negocio: string; zonas: string[]; zonaHoraria: string; horarios: Horario[] };
export type Aviso = { texto: string; deshacer?: () => void; enlace?: { texto: string; href: string } };
export type Mostrador = {
  ocupado: boolean;
  hacer: <F extends Funcion>(funcion: F, datos: Datos<F>) => Promise<ResultadoMostrador>;
  avisar: (a: Aviso) => void;
};
type Parte = "recepcion" | "caja";

export function Pantalla({ local, inicial, onSalir }: { local: Local; inicial: EstadoMostrador | null; onSalir: (motivo?: string) => void }) {
  const { estado, mandar, ocupado, falla, sinConexion } = usePantalla({ zona: "mostrador", inicial, alSalir: onSalir });
  const [elegida, setElegida] = useState<Parte>("recepcion");
  const [aviso, setAviso] = useState<Aviso>();
  const [opciones, setOpciones] = useState(false);
  const suena = useSonido("mostrador");
  const nuevas = estado?.recepcion?.reservas.filter((r) => r.estado === "pendiente") ?? [];
  const alargadas = estado?.recepcion ? seAlargan(estado.recepcion) : [];
  useAlertas("mostrador", "Mostrador", [...nuevas.map((r) => r.id), ...alargadas.map((a) => `mesa-${a.reserva.id}`)]);

  useEffect(() => {
    if (!aviso) return;
    const reloj = setTimeout(() => setAviso(undefined), 12_000);
    return () => clearTimeout(reloj);
  }, [aviso]);

  const ejecutar = useCallback<Mostrador["hacer"]>((funcion, datos) => mandar(() => hacer(funcion, datos)), [mandar]);

  async function salir() {
    await salirMostrador().catch(() => {});
    onSalir();
  }

  if (!estado) {
    return (
      <main role="status" className="mx-auto grid min-h-svh max-w-md content-center justify-items-start gap-5 px-5">
        <h1 className="titulo-2">Mostrador</h1>
        <p className="text-lg">{falla?.mensaje ?? (sinConexion ? "Sin conexión. Seguimos intentando." : "Abriendo el mostrador")}</p>
        {(falla || sinConexion) && <button type="button" onClick={salir} className={ENLACE}>Entrar con otra cuenta</button>}
      </main>
    );
  }

  const { recepcion, caja, yo } = estado;
  const ambas = !!recepcion && !!caja;
  const parte: Parte = !recepcion ? "caja" : !caja ? "recepcion" : elegida;
  const piden = caja?.cuentas.filter((c) => c.piden.length).length ?? 0;
  const mostrador: Mostrador = { ocupado, hacer: ejecutar, avisar: setAviso };
  const cuenta = <button type="button" onClick={() => setOpciones(true)} className={`${ENLACE} min-w-0 truncate font-semibold`}>{yo.nombre}</button>;
  const pestana = (p: Parte, texto: string, n: number): ReactNode => (
    <button type="button" aria-pressed={parte === p} onClick={() => setElegida(p)} className="min-h-12 rounded-lg px-4 font-semibold text-suave aria-pressed:bg-oscuro aria-pressed:text-white sm:px-7">{texto}{n > 0 && ` (${n})`}</button>
  );

  return (
    <div className="flex min-h-svh flex-col bg-[#e9e6df]">
      {sinConexion && <p role="alert" className="sticky top-0 z-20 bg-error px-4 py-3 text-center text-lg font-semibold text-white">Sin conexión. Lo que ves puede haber cambiado.</p>}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pb-10 md:px-7">
        <div className="flex items-center justify-between gap-4 pt-4">
          {ambas ? <div className="grid grid-cols-2 gap-1 rounded-xl bg-white p-1">{pestana("recepcion", "Recepción", nuevas.length + alargadas.length)}{pestana("caja", "Caja", piden)}</div> : <p className="font-semibold">{local.negocio}</p>}
          {cuenta}
        </div>
        {parte === "recepcion" ? <ParteRecepcion recepcion={recepcion!} local={local} mostrador={mostrador} /> : <ParteCaja caja={caja!} encargado={yo.encargado} mostrador={mostrador} />}
      </main>

      <div aria-live="polite" className="sticky bottom-0 z-10 empty:hidden">
        {aviso && (
          <div className="mx-auto mb-3 flex w-[calc(100%-2rem)] max-w-2xl flex-wrap items-center justify-end gap-2 rounded-xl bg-white p-2 pl-5 shadow-profunda">
            <p className="min-w-0 flex-1 basis-52 py-2 text-lg leading-snug font-semibold">{aviso.texto}</p>
            {aviso.enlace && <a href={aviso.enlace.href} target="_blank" rel="noopener noreferrer" className={SUAVE}>{aviso.enlace.texto}</a>}
            {aviso.deshacer && <button type="button" onClick={() => { setAviso(undefined); aviso.deshacer!(); }} className={SUAVE}>Deshacer</button>}
          </div>
        )}
      </div>

      <Hoja abierta={opciones} titulo={yo.nombre} onCerrar={() => setOpciones(false)}>
        <div className="grid justify-items-start gap-5">
          {recepcion && (
            <div>
              <button type="button" onClick={() => cambiarSonido("mostrador", !suena)} className={SUAVE}>{suena ? "Apagar el sonido" : "Encender el sonido"}</button>
              <p className="mt-2 text-suave">Suena cuando entra una reservación por confirmar.</p>
            </div>
          )}
          <button type="button" onClick={salir} className={ENLACE}>Salir de esta cuenta</button>
        </div>
      </Hoja>
    </div>
  );
}
