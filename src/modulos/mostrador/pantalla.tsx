"use client";

import { type ReactNode, useCallback, useEffect, useState } from "react";
import { cambiarSonido, useAlertas, useSonido } from "@/modulos/personal/sonido";
import { usePantalla } from "@/modulos/personal/usar-pantalla";
import type { Horario } from "@/modulos/sucursal/horario";
import { ACCION } from "@/ui/boton";
import { Hoja } from "@/ui/hoja";
import { elegible } from "@/ui/partes";
import { hacer, salirMostrador } from "./acciones";
import { ParteCaja } from "./caja";
import type { Datos, EstadoMostrador, Funcion, ResultadoMostrador } from "./datos";
import { ParteRecepcion } from "./recepcion";
import { seAlargan } from "./sala";

export type Local = { negocio: string; zonas: string[]; zonaHoraria: string; horarios: Horario[]; cerrados: string[] };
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
  // El cliente ya viene a pagar: basta con avisar una vez.
  const quierenPagar = estado?.caja?.solo_caja ? estado.caja.cuentas.flatMap((c) => c.piden.map((s) => `pago-${s.id}`)) : [];
  useAlertas("mostrador", "Mostrador", [...nuevas.map((r) => r.id), ...alargadas.map((a) => `mesa-${a.reserva.id}`)], quierenPagar);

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
        {(falla || sinConexion) && <button type="button" onClick={salir} className={ACCION}>Entrar con otra cuenta</button>}
      </main>
    );
  }

  const { recepcion, caja, yo } = estado;
  const ambas = !!recepcion && !!caja;
  const parte: Parte = !recepcion ? "caja" : !caja ? "recepcion" : elegida;
  const piden = caja?.cuentas.filter((c) => c.piden.length).length ?? 0;
  const mostrador: Mostrador = { ocupado, hacer: ejecutar, avisar: setAviso };
  const cuenta = <button type="button" onClick={() => setOpciones(true)} className={`${ACCION} min-w-0`}><span className="truncate">{yo.nombre}</span></button>;
  const pestana = (p: Parte, texto: string, n: number): ReactNode => (
    <button type="button" aria-pressed={parte === p} onClick={() => setElegida(p)} className={elegible(parte === p)}>{texto}{n > 0 && ` (${n})`}</button>
  );

  const encabezado = (
    <div className="flex items-center justify-between gap-6 px-5 pt-3 md:px-8">
      {ambas ? <div className="flex gap-7">{pestana("recepcion", "Recepción", nuevas.length + alargadas.length)}{pestana("caja", "Caja", piden)}</div> : <p className="text-lg">{local.negocio}</p>}
      {cuenta}
    </div>
  );

  return (
    <div className="flex min-h-svh flex-col">
      {sinConexion && <p role="alert" className="sticky top-0 z-20 bg-error px-4 py-3 text-center text-lg font-bold text-white">Sin conexión. Lo que ves puede haber cambiado.</p>}
      <main className="flex flex-1 flex-col">
        {parte === "recepcion" ? <ParteRecepcion recepcion={recepcion!} local={local} mostrador={mostrador} encabezado={encabezado} /> : <ParteCaja caja={caja!} encargado={yo.encargado} mostrador={mostrador} encabezado={encabezado} />}
      </main>

      <div aria-live="polite" className="sticky bottom-0 z-10 empty:hidden lg:mr-[344px]">
        {aviso && (
          <div className="flex flex-wrap items-center gap-x-7 bg-niebla px-5 py-2.5 md:px-8">
            <p className="min-w-0 flex-1 basis-60 py-1.5 text-xl leading-snug font-semibold">{aviso.texto}</p>
            {aviso.enlace && <a href={aviso.enlace.href} target="_blank" rel="noopener noreferrer" className={`${ACCION} text-lg`}>{aviso.enlace.texto}</a>}
            {aviso.deshacer && <button type="button" onClick={() => { setAviso(undefined); aviso.deshacer!(); }} className={`${ACCION} text-lg`}>Deshacer</button>}
          </div>
        )}
      </div>

      <Hoja abierta={opciones} titulo={yo.nombre} onCerrar={() => setOpciones(false)}>
        <div className="grid justify-items-start gap-5 text-lg">
          {(recepcion || caja?.solo_caja) && (
            <div>
              <button type="button" onClick={() => cambiarSonido("mostrador", !suena)} className={ACCION}>{suena ? "Apagar el sonido" : "Encender el sonido"}</button>
              <p className="text-suave">Suena cuando {[recepcion && "entra una reservación por confirmar", caja?.solo_caja && "alguien quiere pagar"].filter(Boolean).join(" o ")}.</p>
            </div>
          )}
          <button type="button" onClick={salir} className={ACCION}>Salir de esta cuenta</button>
        </div>
      </Hoja>
    </div>
  );
}
