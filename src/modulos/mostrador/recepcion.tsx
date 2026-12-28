"use client";

import { type ReactNode, useState } from "react";
import { pesos } from "@/lib/formato";
import { enlaceWhatsApp } from "@/lib/whatsapp";
import { fechaLarga, sumarDias } from "@/modulos/reservas/horas";
import { hora12 } from "@/modulos/sucursal/horario";
import { Boton } from "@/ui/boton";
import { type EnEspera, personasDe, porHora, rato, type Recepcion, type Reserva } from "./datos";
import { HojaAnotar, HojaDarMesa, HojaEspera, HojaReserva, HojaSentar } from "./hojas-recepcion";
import type { Local, Mostrador } from "./pantalla";
import { Bloque, CLARO, ENLACE, FUERTE, SUAVE } from "./piezas";
import { mesasPorHora, seAlargan } from "./sala";

type Abierta = { hoja: "anotar" | "espera" } | { hoja: "ver" | "mesa" | "llego"; id: string } | { hoja: "sentar"; id: string };

const EN_OSCURO = "inline-flex min-h-12 items-center justify-center rounded-lg bg-white/14 px-4 font-semibold disabled:opacity-60";
const QUEDO = { pendiente: "vuelve a estar por confirmar", confirmada: "confirmada", cancelada: "cancelada", no_vino: "no vino" } as const;

export function ParteRecepcion({ recepcion: rec, local, mostrador }: { recepcion: Recepcion; local: Local; mostrador: Mostrador }) {
  const [elegido, setElegido] = useState("");
  /** Cada hoja empieza en blanco. Al cerrarla sigue montada, para que el foco regrese a su botón. */
  const [hoja, setHoja] = useState<{ a: Abierta; visible: boolean; vez: number }>();
  const abierta = hoja?.a;
  const ve = (h: Abierta["hoja"]) => !!hoja?.visible && hoja.a.hoja === h;
  const dia = elegido || rec.hoy;
  const esHoy = dia === rec.hoy;
  const manana = sumarDias(rec.hoy, 1);
  const abrir = (a: Abierta) => setHoja((h) => ({ a, visible: true, vez: (h?.vez ?? 0) + 1 }));
  const cerrar = () => setHoja((h) => h && { ...h, visible: false });

  const delDia = rec.reservas.filter((r) => r.fecha === dia);
  const pendientes = delDia.filter((r) => r.estado === "pendiente");
  const llegan = delDia.filter((r) => r.estado === "confirmada").sort((a, b) => Number(b.espera !== null) - Number(a.espera !== null));
  const pasaron = delDia.filter((r) => r.estado === "cumplida" || r.estado === "no_vino");
  const otras = rec.reservas.filter((r) => r.estado === "pendiente" && r.fecha !== dia);
  const tope = rec.por_mesas ? rec.mesas.filter((m) => m.reservable && m.asientos).length : rec.cupo;
  const horas = rec.por_mesas ? mesasPorHora(rec, dia) : porHora(rec.reservas, dia).map((h) => ({ hora: h.hora, n: h.personas }));
  const alargadas = seAlargan(rec);

  async function pasar(r: Reserva, a: { id: number; numero: number }, de: { id: number; numero: number }, deshace = false) {
    const res = await mostrador.hacer("recepcion_dar_mesa", { p_reserva: r.id, p_mesa: a.id });
    mostrador.avisar(res.ok ? { texto: `${r.nombre} ahora tiene la mesa ${a.numero}.`, deshacer: deshace ? undefined : () => void pasar(r, de, a, true) } : { texto: res.mensaje });
  }

  async function mover(r: Reserva, a: keyof typeof QUEDO, de: keyof typeof QUEDO = r.estado as "pendiente", deshace = false) {
    const res = await mostrador.hacer("recepcion_mover", { p_reserva: r.id, p_de: de, p_a: a });
    if (!res.ok) return mostrador.avisar({ texto: res.mensaje });
    const wa = (texto: string) => ({ texto: "Avisar por WhatsApp", href: enlaceWhatsApp(`52${r.telefono}`, `Hola, ${r.nombre}. ${texto}`) });
    const cuando = `${fechaLarga(r.fecha)}, ${hora12(r.hora)}`;
    mostrador.avisar({
      texto: `${r.nombre}: ${QUEDO[a]}.${a === "cancelada" && r.anticipo > 0 ? ` Falta devolverle ${pesos(r.anticipo)} de anticipo.` : ""}`,
      deshacer: deshace ? undefined : () => void mover(r, de, a, true),
      enlace: deshace ? undefined
        : a === "confirmada" ? wa(`Tu reservación ${r.folio} en ${local.negocio} está confirmada: ${cuando}, ${personasDe(r.personas)}. Te esperamos.`)
        : a === "cancelada" ? wa(`No tenemos lugar para tu reservación ${r.folio} en ${local.negocio}: ${cuando}. ¿Te acomoda otra hora?`) : undefined,
    });
  }

  const boton = (texto: string, valor: string) => <button type="button" aria-pressed={dia === valor} onClick={() => setElegido(valor)} className={`${CLARO} aria-pressed:bg-oscuro aria-pressed:text-white`}>{texto}</button>;
  const reserva = abierta && "id" in abierta && abierta.hoja !== "sentar" ? rec.reservas.find((r) => r.id === abierta.id) : undefined;
  const espera = abierta?.hoja === "sentar" ? rec.lista.find((l) => l.id === abierta.id) : undefined;
  const key = hoja?.vez;
  const resto = { recepcion: rec, local, mostrador, onCerrar: cerrar };

  return (
    <>
      <header className="flex flex-wrap items-center gap-x-6 gap-y-4 py-5">
        <h1 className="mr-auto text-[2rem] leading-tight font-bold first-letter:uppercase sm:text-[2.5rem]">{esHoy ? `Hoy, ${fechaLarga(dia)}` : dia === manana ? `Mañana, ${fechaLarga(dia)}` : fechaLarga(dia)}</h1>
        <div className="grid w-full grid-cols-3 gap-2.5 sm:flex sm:w-auto">
          {boton("Hoy", rec.hoy)}
          {boton("Mañana", manana)}
          <label className={`${CLARO} relative has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-oscuro ${!esHoy && dia !== manana ? "bg-oscuro! text-white" : ""}`}>
            Elegir día
            <input type="date" aria-label="Elegir día" min={rec.hoy} max={sumarDias(rec.hoy, 90)} value={dia} onChange={(e) => e.target.value && setElegido(e.target.value)} onClick={(e) => { try { e.currentTarget.showPicker(); } catch {} }} className="absolute inset-0 size-full cursor-pointer opacity-0" />
          </label>
          <Boton onClick={() => abrir({ hoja: "anotar" })} className="col-span-full rounded-xl">Anotar reservación</Boton>
        </div>
      </header>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
        <div className="grid grid-cols-1 gap-4">
          {alargadas.length > 0 && (
            <Bloque titulo="Su mesa sigue ocupada" oscuro>
              <ul className="grid grid-cols-1 gap-6">
                {alargadas.map(({ reserva: r, mesa, otras }) => (
                  <li key={r.id} data-alargada={r.folio} className="grid grid-cols-1 items-center gap-x-4 gap-y-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                    <div className="leading-snug">
                      <h3 className="text-lg font-bold wrap-anywhere">{r.nombre}, {personasDe(r.personas)}, {r.tarde < 0 ? `en ${-r.tarde} min` : `a las ${hora12(r.hora)}`}</h3>
                      <p className="text-white/80">{otras[0] ? `La mesa ${mesa.numero} no se ha desocupado. En la ${otras[0].numero} caben ${otras[0].asientos}${otras[0].zona ? `, ${otras[0].zona.toLowerCase()}` : ""}.` : `La mesa ${mesa.numero} no se ha desocupado y no hay otra libre donde quepan. Si llegan antes, toca "Ya llegó" y que esperen su mesa.`}</p>
                    </div>
                    <div className="flex gap-2.5 max-sm:*:flex-1">
                      {otras.length !== 1 && <button type="button" onClick={() => abrir({ hoja: "mesa", id: r.id })} aria-label={`Elegir otra mesa para ${r.nombre}`} className={EN_OSCURO}>{otras.length ? "Otra" : "Ver mesas"}</button>}
                      {otras[0] && <button type="button" disabled={mostrador.ocupado} onClick={() => void pasar(r, otras[0]!, mesa)} aria-label={`Pasar a ${r.nombre} a la mesa ${otras[0].numero}`} className="min-h-12 rounded-lg bg-white px-5 font-semibold text-oscuro disabled:opacity-60">Pasar a la {otras[0].numero}</button>}
                    </div>
                  </li>
                ))}
              </ul>
            </Bloque>
          )}
          {pendientes.length > 0 && (
            <Bloque titulo="Por confirmar" oscuro>
              <ul className="grid grid-cols-1 gap-6">
                {pendientes.map((r) => (
                  <Renglon key={r.id} reserva={r} detalle={[r.zona, r.mesa ? `mesa ${r.mesa}` : rec.por_mesas && "sin mesa libre donde quepan", r.anticipo > 0 && `dejó ${pesos(r.anticipo)} de anticipo`]} onVer={() => abrir({ hoja: "ver", id: r.id })} claseDetalle="text-white/80">
                    <button type="button" disabled={mostrador.ocupado} onClick={() => void mover(r, "cancelada")} aria-label={`No hay lugar para ${r.nombre}`} className={EN_OSCURO}>No hay lugar</button>
                    <button type="button" disabled={mostrador.ocupado} onClick={() => void mover(r, "confirmada")} aria-label={`Confirmar a ${r.nombre}`} className="min-h-12 rounded-lg bg-white px-5 font-semibold text-oscuro disabled:opacity-60">Confirmar</button>
                  </Renglon>
                ))}
              </ul>
            </Bloque>
          )}
          {otras.length > 0 && (
            <button type="button" onClick={() => setElegido(otras[0]!.fecha)} className={`${CLARO} justify-between! gap-4 py-3 text-left!`}>
              <span>{otras.length === 1 ? "Hay 1 por confirmar" : `Hay ${otras.length} por confirmar`} en otros días</span><span className="underline underline-offset-5">Ver {fechaLarga(otras[0]!.fecha)}</span>
            </button>
          )}
          <Bloque titulo={esHoy ? "Llegan hoy" : "Llegan ese día"}>
            {llegan.length === 0 && <p className="text-lg text-suave">{delDia.length ? "Nadie más con reservación confirmada." : "No hay reservaciones. Las que hagan en la página aparecen aquí; las de teléfono, anótalas tú."}</p>}
            <ul className="grid grid-cols-1 gap-6">
              {llegan.map((r) => {
                const mesa = r.mesa ? `${r.zona}, mesa ${r.mesa}` : `${r.zona}, falta asignar mesa`;
                return (
                  <Renglon key={r.id} reserva={r} onVer={() => abrir({ hoja: "ver", id: r.id })} detalle={[mesa]} urge={r.espera !== null ? `Ya está aquí, espera desde hace ${rato(r.espera)}` : esHoy && r.tarde >= 10 ? `Van ${rato(r.tarde)} tarde` : undefined}>
                    {r.espera === null && esHoy && r.tarde >= 10
                      ? <button type="button" disabled={mostrador.ocupado} onClick={() => void mover(r, "no_vino")} aria-label={`${r.nombre} no vino`} className={SUAVE}>No vino</button>
                      : !r.mesa && r.espera === null && <button type="button" onClick={() => abrir({ hoja: "mesa", id: r.id })} aria-label={`Dar mesa a ${r.nombre}`} className={SUAVE}>Dar mesa</button>}
                    {esHoy && <button type="button" onClick={() => abrir({ hoja: "llego", id: r.id })} aria-label={r.espera !== null ? `Sentar a ${r.nombre}` : `Ya llegó ${r.nombre}`} className={FUERTE}>{r.espera !== null ? "Sentar" : "Ya llegó"}</button>}
                  </Renglon>
                );
              })}
            </ul>
            {pasaron.length > 0 && (
              <details className="mt-5">
                <summary className="w-fit leading-11 text-suave underline underline-offset-5">Ya llegaron o no vinieron ({pasaron.length})</summary>
                <ul className="grid grid-cols-1 gap-5 pt-3">
                  {pasaron.map((r) => (
                    <Renglon key={r.id} reserva={r} onVer={() => abrir({ hoja: "ver", id: r.id })} detalle={[r.estado === "no_vino" ? "No vino" : r.mesa ? `Llegó, mesa ${r.mesa}` : "Llegó"]}>
                      {r.estado === "no_vino" && esHoy && <button type="button" onClick={() => abrir({ hoja: "llego", id: r.id })} aria-label={`Sí llegó ${r.nombre}`} className={SUAVE}>Sí llegó</button>}
                    </Renglon>
                  ))}
                </ul>
              </details>
            )}
          </Bloque>
        </div>

        <div className="grid grid-cols-1 gap-4">
          <Bloque titulo={rec.por_mesas ? "Mesas apartadas" : "Lugares ocupados"}>
            {!horas.length && <p className="text-lg text-suave">Todavía nadie reserva ese día.</p>}
            <ul className="grid grid-cols-1 gap-3.5">
              {horas.map(({ hora, n }) => {
                const parte = tope ? n / tope : 0;
                return (
                  <li key={hora} className="grid grid-cols-[4.25rem_1fr_auto] items-center gap-3 tabular-nums">
                    <span>{hora12(`${String(hora).padStart(2, "0")}:00`)}</span>
                    {tope ? <span aria-hidden className="h-4 overflow-hidden rounded bg-niebla"><span className={`block h-full rounded-r ${parte >= 0.85 ? "bg-acento" : "bg-oscuro"}`} style={{ width: `${Math.min(100, parte * 100)}%` }} /></span> : <span />}
                    <span className="text-right">{tope ? `${n} de ${tope}` : personasDe(n)}</span>
                  </li>
                );
              })}
            </ul>
            {!!tope && horas.length > 0 && <p className="mt-4 leading-snug text-suave">La página deja de ofrecer una hora cuando {rec.por_mesas ? "no hay mesa donde quepa el grupo" : "se llena"}.</p>}
          </Bloque>
          {esHoy && (
            <Bloque titulo="Esperan mesa">
              {!rec.lista.length && <p className="mb-4 text-lg text-suave">Nadie espera.</p>}
              <ul className="mb-5 grid grid-cols-1 gap-4 empty:hidden">
                {rec.lista.map((l) => <Espera key={l.id} persona={l} onSentar={() => abrir({ hoja: "sentar", id: l.id })} />)}
              </ul>
              <button type="button" onClick={() => abrir({ hoja: "espera" })} className={`${SUAVE} w-full`}>Agregar a la lista</button>
            </Bloque>
          )}
        </div>
      </div>

      {abierta?.hoja === "anotar" && <HojaAnotar key={`a${key}`} {...resto} abierta={ve("anotar")} dia={dia} />}
      <HojaEspera key={`e${key}`} {...resto} abierta={ve("espera")} />
      {reserva && <HojaReserva key={`v${key}`} {...resto} abierta={ve("ver")} reserva={reserva} esHoy={esHoy} onMover={(a) => { cerrar(); void mover(reserva, a); }} onMesa={() => abrir({ hoja: "mesa", id: reserva.id })} />}
      {reserva && <HojaDarMesa key={`m${key}`} {...resto} abierta={ve("mesa")} reserva={reserva} esHoy={esHoy} />}
      {reserva && <HojaSentar key={`s${key}`} {...resto} abierta={ve("llego")} quien={reserva} sugerida={reserva.mesa_id} reservaId={reserva.id} yaEspera={reserva.espera !== null} onElegir={(m) => mostrador.hacer("recepcion_llego", { p_reserva: reserva.id, p_mesa: m })} />}
      {espera && <HojaSentar key={`l${key}`} {...resto} abierta={ve("sentar")} quien={espera} sugerida={null} yaEspera onElegir={(m) => mostrador.hacer("recepcion_sentar", { p_espera: espera.id, p_mesa: m })} onSeFue={() => mostrador.hacer("recepcion_sentar", { p_espera: espera.id, p_mesa: null })} />}
    </>
  );
}

type PropsRenglon = { reserva: Reserva; detalle: (string | false)[]; urge?: string; claseDetalle?: string; onVer: () => void; children: ReactNode };

function Renglon({ reserva: r, detalle, urge, claseDetalle = "text-suave", onVer, children }: PropsRenglon) {
  return (
    <li data-reserva={r.folio} className="grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-x-2.5 gap-y-3 sm:grid-cols-[5.5rem_minmax(0,1fr)_auto]">
      <span className="self-start text-lg leading-11 font-bold whitespace-nowrap tabular-nums sm:self-center sm:leading-snug">{hora12(r.hora)}</span>
      <div className="min-w-0 leading-snug">
        <h3><button type="button" onClick={onVer} className="min-h-11 text-left text-lg leading-snug font-bold wrap-anywhere decoration-1 underline-offset-4 hover:underline sm:min-h-0">{r.nombre}, {personasDe(r.personas)}</button></h3>
        {urge && <p className="font-bold text-error">{urge}</p>}
        <p className={claseDetalle}>{detalle.filter(Boolean).join(", ")}</p>
        {r.nota && <p className="font-semibold wrap-anywhere">{r.nota}</p>}
      </div>
      <div className="col-span-full flex gap-2.5 empty:hidden max-sm:*:flex-1 sm:col-span-1">{children}</div>
    </li>
  );
}

const Espera = ({ persona: l, onSentar }: { persona: EnEspera; onSentar: () => void }) => (
  <li data-espera={l.nombre} className="flex items-center justify-between gap-4">
    <div className="min-w-0 leading-snug">
      <p className="text-lg font-bold wrap-anywhere">{l.nombre}, {l.personas}</p>
      <p className="text-suave">{l.espera < 1 ? "Recién llegó" : rato(l.espera)}{l.telefono && <>, <a href={`tel:+52${l.telefono}`} className={ENLACE}>llamar</a></>}</p>
    </div>
    <button type="button" onClick={onSentar} aria-label={`Sentar a ${l.nombre}`} className={FUERTE}>Sentar</button>
  </li>
);
