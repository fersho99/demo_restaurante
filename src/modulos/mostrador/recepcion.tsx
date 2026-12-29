"use client";

import { type ReactNode, useState } from "react";
import { pesos } from "@/lib/formato";
import { enlaceWhatsApp } from "@/lib/whatsapp";
import { fechaLarga, sumarDias } from "@/modulos/reservas/horas";
import { hora12 } from "@/modulos/sucursal/horario";
import { ACCION, Boton } from "@/ui/boton";
import { DOS_PARTES, LADO, TITULO } from "@/ui/partes";
import { type EnEspera, personasDe, porHora, rato, type Recepcion, type Reserva } from "./datos";
import { HojaAnotar, HojaDarMesa, HojaEspera, HojaReserva, HojaSentar } from "./hojas-recepcion";
import type { Local, Mostrador } from "./pantalla";
import { FILA } from "./piezas";
import { mesasPorHora, seAlargan } from "./sala";

type Abierta = { hoja: "anotar" | "espera" } | { hoja: "ver" | "mesa" | "llego"; id: string } | { hoja: "sentar"; id: string };

const QUEDO = { pendiente: "vuelve a estar por confirmar", confirmada: "confirmada", cancelada: "cancelada", no_vino: "no vino" } as const;

const DIA = (activo: boolean) => `relative inline-flex min-h-12 items-center text-lg has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-oscuro ${activo ? "font-bold" : "underline underline-offset-5"}`;

export function ParteRecepcion({ recepcion: rec, local, mostrador, encabezado }: { recepcion: Recepcion; local: Local; mostrador: Mostrador; encabezado: ReactNode }) {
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

  const boton = (texto: string, valor: string) => <button type="button" aria-pressed={dia === valor} onClick={() => setElegido(valor)} className={DIA(dia === valor)}>{texto}</button>;
  const reserva = abierta && "id" in abierta && abierta.hoja !== "sentar" ? rec.reservas.find((r) => r.id === abierta.id) : undefined;
  const espera = abierta?.hoja === "sentar" ? rec.lista.find((l) => l.id === abierta.id) : undefined;
  const key = hoja?.vez;
  const resto = { recepcion: rec, local, mostrador, onCerrar: cerrar };

  return (
    <div className={DOS_PARTES}>
      <div className="min-w-0 pb-10">
        {encabezado}
        <header className="flex flex-wrap items-center justify-between gap-x-8 gap-y-1 px-5 pt-3 pb-4 md:px-8">
          <h1 className={`${TITULO} first-letter:uppercase`}>{esHoy ? `Hoy, ${fechaLarga(dia)}` : dia === manana ? `Mañana, ${fechaLarga(dia)}` : fechaLarga(dia)}</h1>
          <div className="flex gap-6">
            {boton("Hoy", rec.hoy)}
            {boton("Mañana", manana)}
            <label className={DIA(!esHoy && dia !== manana)}>
              Elegir día
              <input type="date" aria-label="Elegir día" min={rec.hoy} max={sumarDias(rec.hoy, 90)} value={dia} onChange={(e) => e.target.value && setElegido(e.target.value)} onClick={(e) => { try { e.currentTarget.showPicker(); } catch {} }} className="absolute inset-0 size-full cursor-pointer opacity-0" />
            </label>
          </div>
        </header>

        {alargadas.length > 0 && (
          <section aria-label="Su mesa sigue ocupada" className="bg-acento py-5 text-sobre-acento">
            <h2 className="px-5 text-lg font-semibold md:px-8">Su mesa sigue ocupada</h2>
            <ul>
              {alargadas.map(({ reserva: r, mesa, otras }) => (
                <li key={r.id} data-alargada={r.folio} className="grid gap-x-8 px-5 pt-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end md:px-8">
                  <div className="leading-snug">
                    <h3 className="text-[1.75rem] leading-tight font-bold tracking-[-.01em] wrap-anywhere">{r.nombre}, {personasDe(r.personas)}, {r.tarde < 0 ? `en ${-r.tarde} min` : `a las ${hora12(r.hora)}`}</h3>
                    <p className="mt-1 text-lg leading-snug">{otras[0] ? `La mesa ${mesa.numero} no se ha desocupado. En la ${otras[0].numero} caben ${otras[0].asientos}${otras[0].zona ? `, ${otras[0].zona.toLowerCase()}` : ""}.` : `La mesa ${mesa.numero} no se ha desocupado y no hay otra libre donde quepan. Si llegan antes, toca "Ya llegó" y que esperen su mesa.`}</p>
                  </div>
                  <div className="flex gap-7 text-lg max-sm:justify-between">
                    {otras.length !== 1 && <button type="button" onClick={() => abrir({ hoja: "mesa", id: r.id })} aria-label={`Elegir otra mesa para ${r.nombre}`} className={ACCION}>{otras.length ? "Otra" : "Ver mesas"}</button>}
                    {otras[0] && <button type="button" disabled={mostrador.ocupado} onClick={() => void pasar(r, otras[0]!, mesa)} aria-label={`Pasar a ${r.nombre} a la mesa ${otras[0].numero}`} className={ACCION}>Pasar a la {otras[0].numero}</button>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
        {pendientes.length > 0 && (
          <section aria-label="Por confirmar" className="bg-acento py-5 text-sobre-acento">
            <h2 className="px-5 text-lg font-semibold md:px-8">Por confirmar</h2>
            <ul>
              {pendientes.map((r) => (
                <Renglon key={r.id} reserva={r} detalle={[r.zona, r.mesa ? `mesa ${r.mesa}` : rec.por_mesas && "sin mesa libre donde quepan", r.anticipo > 0 && `dejó ${pesos(r.anticipo)} de anticipo`]} onVer={() => abrir({ hoja: "ver", id: r.id })} enRojo>
                  <button type="button" disabled={mostrador.ocupado} onClick={() => void mover(r, "cancelada")} aria-label={`No hay lugar para ${r.nombre}`} className={ACCION}>No hay lugar</button>
                  <button type="button" disabled={mostrador.ocupado} onClick={() => void mover(r, "confirmada")} aria-label={`Confirmar a ${r.nombre}`} className={ACCION}>Confirmar</button>
                </Renglon>
              ))}
            </ul>
          </section>
        )}
        {otras.length > 0 && (
          <p className="flex flex-wrap items-center gap-x-4 px-5 pt-3 text-lg md:px-8">
            {otras.length === 1 ? "Hay 1 por confirmar" : `Hay ${otras.length} por confirmar`} en otros días.
            <button type="button" onClick={() => setElegido(otras[0]!.fecha)} className={ACCION}>Ver {fechaLarga(otras[0]!.fecha)}</button>
          </p>
        )}
        <section aria-label={esHoy ? "Llegan hoy" : "Llegan ese día"} className="pt-5">
          <h2 className="px-5 text-lg font-semibold text-suave md:px-8">{esHoy ? "Llegan hoy" : "Llegan ese día"}</h2>
          {llegan.length === 0 && <p className="px-5 pt-2 text-lg md:px-8">{delDia.length ? "Nadie más con reservación confirmada." : "No hay reservaciones. Las que hagan en la página aparecen aquí; las de teléfono, anótalas tú."}</p>}
          <ul>
            {llegan.map((r) => {
              const mesa = r.mesa ? `${r.zona}, mesa ${r.mesa}` : `${r.zona}, falta asignar mesa`;
              return (
                <Renglon key={r.id} reserva={r} onVer={() => abrir({ hoja: "ver", id: r.id })} detalle={[mesa]} urge={r.espera !== null ? `Ya está aquí, espera desde hace ${rato(r.espera)}` : esHoy && r.tarde >= 10 ? `Van ${rato(r.tarde)} tarde` : undefined}>
                  {r.espera === null && esHoy && r.tarde >= 10
                    ? <button type="button" disabled={mostrador.ocupado} onClick={() => void mover(r, "no_vino")} aria-label={`${r.nombre} no vino`} className={ACCION}>No vino</button>
                    : !r.mesa && r.espera === null && <button type="button" onClick={() => abrir({ hoja: "mesa", id: r.id })} aria-label={`Dar mesa a ${r.nombre}`} className={ACCION}>Dar mesa</button>}
                  {esHoy && <button type="button" onClick={() => abrir({ hoja: "llego", id: r.id })} aria-label={r.espera !== null ? `Sentar a ${r.nombre}` : `Ya llegó ${r.nombre}`} className={ACCION}>{r.espera !== null ? "Sentar" : "Ya llegó"}</button>}
                </Renglon>
              );
            })}
          </ul>
          {pasaron.length > 0 && (
            <details className="mt-4">
              <summary className="mx-5 w-fit leading-11 text-suave underline underline-offset-5 md:mx-8">Ya llegaron o no vinieron ({pasaron.length})</summary>
              <ul>
                {pasaron.map((r) => (
                  <Renglon key={r.id} reserva={r} onVer={() => abrir({ hoja: "ver", id: r.id })} detalle={[r.estado === "no_vino" ? "No vino" : r.mesa ? `Llegó, mesa ${r.mesa}` : "Llegó"]}>
                    {r.estado === "no_vino" && esHoy && <button type="button" onClick={() => abrir({ hoja: "llego", id: r.id })} aria-label={`Sí llegó ${r.nombre}`} className={ACCION}>Sí llegó</button>}
                  </Renglon>
                ))}
              </ul>
            </details>
          )}
        </section>
      </div>

      <aside aria-label={esHoy ? "Lista de espera y mesas apartadas" : "Mesas apartadas"} className={`${LADO} max-lg:pb-[calc(68px+env(safe-area-inset-bottom))]`}>
        <div className="grid gap-9 px-5 pt-7 pb-8 md:px-7">
          {esHoy && (
            <section aria-label="Esperan mesa">
              <h2 className={TITULO}>{rec.lista.length ? `${rec.lista.length} ${rec.lista.length === 1 ? "espera" : "esperan"} mesa` : "Nadie espera mesa"}</h2>
              <ul className="grid grid-cols-1 gap-3 pt-4 empty:hidden">
                {rec.lista.map((l) => <Espera key={l.id} persona={l} onSentar={() => abrir({ hoja: "sentar", id: l.id })} />)}
              </ul>
              <button type="button" onClick={() => abrir({ hoja: "espera" })} className={`${ACCION} mt-2 text-lg`}>Agregar a la lista</button>
            </section>
          )}
          <section aria-label={rec.por_mesas ? "Mesas apartadas" : "Lugares ocupados"}>
            <h2 className="text-lg font-bold">{rec.por_mesas ? "Mesas apartadas" : "Lugares ocupados"}</h2>
            {!horas.length && <p className="pt-1 text-white/80">Todavía nadie reserva ese día.</p>}
            <ul className="grid grid-cols-1 gap-2.5 pt-3 empty:hidden">
              {horas.map(({ hora, n }) => {
                const parte = tope ? n / tope : 0;
                return (
                  <li key={hora} className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-3 tabular-nums">
                    <span>{hora12(`${String(hora).padStart(2, "0")}:00`)}</span>
                    {tope ? <span aria-hidden className="h-4 bg-white/18"><span className={`block h-full ${parte >= 0.85 ? "bg-acento" : "bg-white"}`} style={{ width: `${Math.min(100, parte * 100)}%` }} /></span> : <span />}
                    <span className="text-right">{tope ? `${n} de ${tope}` : personasDe(n)}</span>
                  </li>
                );
              })}
            </ul>
            {!!tope && horas.length > 0 && <p className="mt-4 leading-snug text-white/80">La página deja de ofrecer una hora cuando {rec.por_mesas ? "no hay mesa donde quepa el grupo" : "se llena"}.</p>}
          </section>
        </div>
        <Boton barra onClick={() => abrir({ hoja: "anotar" })} className="mt-auto max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-9 lg:px-7!">Anotar reservación</Boton>
      </aside>

      {abierta?.hoja === "anotar" && <HojaAnotar key={`a${key}`} {...resto} abierta={ve("anotar")} dia={dia} />}
      <HojaEspera key={`e${key}`} {...resto} abierta={ve("espera")} />
      {reserva && <HojaReserva key={`v${key}`} {...resto} abierta={ve("ver")} reserva={reserva} esHoy={esHoy} onMover={(a) => { cerrar(); void mover(reserva, a); }} onMesa={() => abrir({ hoja: "mesa", id: reserva.id })} />}
      {reserva && <HojaDarMesa key={`m${key}`} {...resto} abierta={ve("mesa")} reserva={reserva} esHoy={esHoy} />}
      {reserva && <HojaSentar key={`s${key}`} {...resto} abierta={ve("llego")} quien={reserva} sugerida={reserva.mesa_id} reservaId={reserva.id} yaEspera={reserva.espera !== null} onElegir={(m) => mostrador.hacer("recepcion_llego", { p_reserva: reserva.id, p_mesa: m })} />}
      {espera && <HojaSentar key={`l${key}`} {...resto} abierta={ve("sentar")} quien={espera} sugerida={null} yaEspera onElegir={(m) => mostrador.hacer("recepcion_sentar", { p_espera: espera.id, p_mesa: m })} onSeFue={() => mostrador.hacer("recepcion_sentar", { p_espera: espera.id, p_mesa: null })} />}
    </div>
  );
}

type PropsRenglon = { reserva: Reserva; detalle: (string | false)[]; urge?: string; enRojo?: boolean; onVer: () => void; children: ReactNode };

function Renglon({ reserva: r, detalle, urge, enRojo = false, onVer, children }: PropsRenglon) {
  const [hora, parte] = hora12(r.hora).split(/\s+/);
  return (
    <li data-reserva={r.folio} className={`${FILA} py-3`}>
      <p className="font-bold whitespace-nowrap tabular-nums"><span className="block text-[1.75rem] leading-none tracking-[-.02em]">{hora}</span> <span className="text-base font-semibold">{parte}</span></p>
      <div className="min-w-0 leading-snug sm:pr-5 sm:pl-4">
        <h3><button type="button" onClick={onVer} className="min-h-11 text-left text-[1.1875rem] leading-snug font-bold wrap-anywhere decoration-2 underline-offset-4 hover:underline max-sm:-mt-2">{r.nombre}, {personasDe(r.personas)}</button></h3>
        {urge && <p className="font-bold text-acento">{urge}</p>}
        <p className={enRojo ? "" : "text-suave"}>{detalle.filter(Boolean).join(", ")}</p>
        {r.nota && <p className="font-semibold wrap-anywhere">{r.nota}</p>}
      </div>
      <div className="flex gap-7 text-lg empty:hidden max-sm:col-start-2 sm:items-start">{children}</div>
    </li>
  );
}

const Espera = ({ persona: l, onSentar }: { persona: EnEspera; onSentar: () => void }) => (
  <li data-espera={l.nombre} className="flex items-center justify-between gap-4">
    <div className="min-w-0 leading-snug">
      <p className="text-lg font-bold wrap-anywhere">{l.nombre}, {l.personas}</p>
      <p className="text-white/80">{l.espera < 1 ? "Recién llegó" : rato(l.espera)}{l.telefono && <>, <a href={`tel:+52${l.telefono}`} className="inline-flex min-h-11 items-center underline underline-offset-5">llamar</a></>}</p>
    </div>
    <button type="button" onClick={onSentar} aria-label={`Sentar a ${l.nombre}`} className={`${ACCION} text-lg`}>Sentar</button>
  </li>
);
