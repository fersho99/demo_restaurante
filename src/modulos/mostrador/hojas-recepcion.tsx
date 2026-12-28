"use client";

import { type FormEvent, useRef, useState } from "react";
import type { z } from "zod";
import { pesos } from "@/lib/formato";
import { enlaceWhatsApp } from "@/lib/whatsapp";
import { nuevaClave } from "@/modulos/pedido/carrito";
import { fechaLarga, horasPara, sumarDias } from "@/modulos/reservas/horas";
import { ahoraEn, hora12 } from "@/modulos/sucursal/horario";
import { Boton } from "@/ui/boton";
import { atributos, Campo, Falla, Hoja } from "@/ui/hoja";
import { esquemaAnotar, esquemaEspera, type MesaSala, personasDe, porHora, type Recepcion, type Reserva, type ResultadoMostrador } from "./datos";
import type { Local, Mostrador } from "./pantalla";
import { Dato, ENLACE, OPCION, SUAVE } from "./piezas";
import { apartadaPara, cabe, mayorGrupo } from "./sala";

type Comun = { abierta: boolean; onCerrar: () => void; recepcion: Recepcion; local: Local; mostrador: Mostrador };

function fallasDe(error: z.ZodError) {
  const f: Record<string, string> = {};
  for (const i of error.issues) f[String(i.path[0])] ??= i.message;
  return f;
}

/** Quien llama no paga anticipo: queda confirmada de una vez. */
export function HojaAnotar({ abierta, onCerrar, recepcion: rec, local, mostrador, dia }: Comun & { dia: string }) {
  const [fecha, setFecha] = useState(dia);
  const [hora, setHora] = useState("");
  const [personas, setPersonas] = useState("");
  const [fallas, setFallas] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const clave = useRef("");
  const horas = fecha ? horasPara(fecha, local.horarios, local.zonaHoraria) : [];
  const van = porHora(rec.reservas, fecha).find((h) => h.hora === Number(hora.slice(0, 2)))?.personas ?? 0;
  const libres = !hora || !fecha ? Infinity : rec.por_mesas ? mayorGrupo(rec, { fecha, hora }) : rec.cupo ? Math.max(0, rec.cupo - van) : Infinity;
  const pasa = Number(personas) > libres;

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    clave.current ||= nuevaClave();
    const datos = {
      clave: clave.current, nombre: String(f.get("nombre")), telefono: String(f.get("telefono")), personas: Number(personas), fecha, hora,
      zona: String(f.get("zona") ?? ""), nota: String(f.get("nota")), forzar: pasa,
    };
    const r = esquemaAnotar.safeParse(datos);
    setError("");
    if (!r.success) return setFallas(fallasDe(r.error));
    setFallas({});
    const hecho = await mostrador.hacer("recepcion_anotar", { datos });
    if (!hecho.ok) return setError(hecho.mensaje);
    onCerrar();
    mostrador.avisar({ texto: `Anotada: ${r.data.nombre}, ${fechaLarga(fecha)}, ${hora12(hora)}.` });
  }
  return (
    <Hoja abierta={abierta} titulo="Anotar reservación" onCerrar={onCerrar}>
      <form onSubmit={enviar} noValidate className="grid gap-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Campo id="a-nombre" etiqueta="Nombre" falla={fallas.nombre}><input {...atributos("a-nombre", fallas.nombre)} name="nombre" autoComplete="off" maxLength={80} /></Campo>
          <Campo id="a-telefono" etiqueta="Teléfono" falla={fallas.telefono}><input {...atributos("a-telefono", fallas.telefono)} name="telefono" type="tel" inputMode="tel" autoComplete="off" maxLength={20} /></Campo>
        </div>
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-[.7fr_1.2fr_1fr] sm:gap-3">
          <Campo id="a-personas" etiqueta="Personas" falla={fallas.personas}><input {...atributos("a-personas", fallas.personas)} inputMode="numeric" autoComplete="off" maxLength={3} value={personas} onChange={(e) => setPersonas(e.target.value.replace(/\D/g, ""))} /></Campo>
          <Campo id="a-hora" etiqueta="Hora" falla={fallas.hora}>
            <select {...atributos("a-hora", fallas.hora)} value={hora} onChange={(e) => setHora(e.target.value)}>
              <option value="" disabled>{horas.length ? "Elige" : "Sin horario"}</option>
              {horas.map((h) => <option key={h} value={h}>{hora12(h)}</option>)}
            </select>
          </Campo>
          <div className="col-span-full sm:order-first sm:col-span-1">
            <Campo id="a-fecha" etiqueta="Fecha" falla={fallas.fecha}><input {...atributos("a-fecha", fallas.fecha)} type="date" min={rec.hoy} max={sumarDias(rec.hoy, 90)} value={fecha} onChange={(e) => { setFecha(e.target.value); setHora(""); }} /></Campo>
          </div>
        </div>
        <fieldset className="min-w-0">
          <legend className="mb-2 font-semibold">Zona</legend>
          <div className="grid grid-cols-2 gap-2.5">
            {local.zonas.map((z) => <label key={z} className={`${OPCION} justify-center px-3 text-center text-base`}><input type="radio" name="zona" value={z} className="sr-only" />{z}</label>)}
          </div>
          {fallas.zona && <p className="mt-2 font-semibold text-error">{fallas.zona}</p>}
        </fieldset>
        <Campo id="a-nota" etiqueta="Nota (opcional)" falla={fallas.nota}><input {...atributos("a-nota", fallas.nota)} name="nota" autoComplete="off" maxLength={200} placeholder="Silla para bebé" /></Campo>
        {pasa && <p role="status" className="rounded-lg bg-niebla p-4 font-semibold">{!libres ? (rec.por_mesas ? "A esa hora ya no hay mesas para reservar." : "Esa hora ya está llena.") : rec.por_mesas ? `La mesa libre más grande a esa hora es para ${libres}.` : `A esa hora solo ${libres === 1 ? "queda 1 lugar" : `quedan ${libres} lugares`}.`} Puedes anotarla si sabes que van a caber.</p>}
        <Falla>{error}</Falla>
        <div className="grid gap-3">
          <Boton type="submit" disabled={mostrador.ocupado} className="w-full">{mostrador.ocupado ? "Guardando" : pasa ? "Anotar de todos modos" : "Anotar"}</Boton>
          <p className="text-suave">Queda confirmada y sin anticipo. Dile que el aviso de privacidad está en la página.</p>
        </div>
      </form>
    </Hoja>
  );
}

export function HojaEspera({ abierta, onCerrar, mostrador }: Comun) {
  const [fallas, setFallas] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const clave = useRef("");
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    clave.current ||= nuevaClave();
    const datos = { clave: clave.current, nombre: String(f.get("nombre")), telefono: String(f.get("telefono")), personas: Number(f.get("personas")) };
    const r = esquemaEspera.safeParse(datos);
    setError("");
    if (!r.success) return setFallas(fallasDe(r.error));
    setFallas({});
    const hecho = await mostrador.hacer("recepcion_esperar", { datos });
    if (!hecho.ok) return setError(hecho.mensaje);
    onCerrar();
  }
  return (
    <Hoja abierta={abierta} titulo="Agregar a la lista" onCerrar={onCerrar}>
      <form onSubmit={enviar} noValidate className="grid gap-5">
        <Campo id="e-nombre" etiqueta="Nombre" falla={fallas.nombre}><input {...atributos("e-nombre", fallas.nombre)} name="nombre" autoComplete="off" maxLength={80} /></Campo>
        <Campo id="e-personas" etiqueta="Personas" falla={fallas.personas}><input {...atributos("e-personas", fallas.personas)} name="personas" inputMode="numeric" autoComplete="off" maxLength={3} /></Campo>
        <Campo id="e-telefono" etiqueta="Teléfono (opcional)" falla={fallas.telefono}><input {...atributos("e-telefono", fallas.telefono)} name="telefono" type="tel" inputMode="tel" autoComplete="off" maxLength={20} /></Campo>
        <Falla>{error}</Falla>
        <Boton type="submit" disabled={mostrador.ocupado} className="w-full">{mostrador.ocupado ? "Guardando" : "Agregar a la lista"}</Boton>
      </form>
    </Hoja>
  );
}

const ESTADOS = { pendiente: "Por confirmar", confirmada: "Confirmada", cumplida: "Ya llegó", no_vino: "No vino" } as const;

export function HojaReserva({ abierta, onCerrar, reserva: r, esHoy, mostrador, onMover, onMesa }: Comun & { reserva: Reserva; esHoy: boolean; onMover: (a: "pendiente" | "confirmada" | "cancelada" | "no_vino") => void; onMesa: () => void }) {
  const viva = r.estado === "pendiente" || r.estado === "confirmada";
  return (
    <Hoja abierta={abierta} titulo={r.nombre} onCerrar={onCerrar}>
      <div className="grid gap-6">
        <div className="grid gap-2 text-lg">
          <Dato nombre="Reservación" valor={`${r.folio}, ${ESTADOS[r.estado].toLowerCase()}`} />
          <Dato nombre="Cuándo" valor={`${fechaLarga(r.fecha)}, ${hora12(r.hora)}`} />
          <Dato nombre="Cuántos" valor={personasDe(r.personas)} />
          <Dato nombre="Zona" valor={r.zona} />
          <Dato nombre="Mesa" valor={r.mesa ? String(r.mesa) : "Sin asignar"} />
          <Dato nombre="Anticipo" valor={r.anticipo > 0 ? pesos(r.anticipo) : "No dejó"} />
          <Dato nombre="Teléfono" valor={r.telefono.replace(/(\d{3})(\d{3})(\d{4})/, "$1 $2 $3")} />
          <Dato nombre="La hizo" valor={r.origen === "web" ? "En la página" : "Por teléfono"} />
          {r.nota && <p className="font-semibold break-words">{r.nota}</p>}
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <a href={`tel:+52${r.telefono}`} className={SUAVE}>Llamar</a>
          <a href={enlaceWhatsApp(`52${r.telefono}`, `Hola, ${r.nombre}.`)} target="_blank" rel="noopener noreferrer" className={SUAVE}>WhatsApp</a>
          {viva && <button type="button" onClick={onMesa} className={`${SUAVE} col-span-full`}>{r.mesa ? "Cambiar la mesa" : "Dar mesa"}</button>}
        </div>
        {viva && (
          <div className="flex flex-wrap gap-x-8">
            {r.estado === "confirmada" && esHoy && r.tarde >= 0 && r.espera === null && <button type="button" disabled={mostrador.ocupado} onClick={() => onMover("no_vino")} className={ENLACE}>No vino</button>}
            <button type="button" disabled={mostrador.ocupado} onClick={() => onMover("cancelada")} className={ENLACE}>Cancelar la reservación</button>
          </div>
        )}
      </div>
    </Hoja>
  );
}

type Opcion = MesaSala & { apartada?: string };
const asientosDe = (n: number) => (n === 1 ? "1 asiento" : `${n} asientos`);

function Mesas({ mesas, elegida, ocupado, bloqueaApartadas = false, onElegir }: { mesas: Opcion[]; elegida: number | null; ocupado: boolean; bloqueaApartadas?: boolean; onElegir: (m: MesaSala) => void }) {
  return (
    <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
      {mesas.map((m) => {
        const detalle = [m.asientos && asientosDe(m.asientos), m.apartada ? `apartada ${hora12(m.apartada)}` : m.ocupada && "ocupada"].filter(Boolean) as string[];
        return (
          <li key={m.id}>
            <button type="button" aria-pressed={m.id === elegida} disabled={ocupado || (bloqueaApartadas && !!m.apartada)} onClick={() => onElegir(m)} aria-label={[`Mesa ${m.numero}`, ...detalle].join(", ")} className="grid h-full min-h-20 w-full content-center rounded-xl bg-niebla px-1 py-2 text-2xl leading-tight font-bold disabled:opacity-60 aria-pressed:bg-oscuro aria-pressed:text-white">
              {m.numero}
              {detalle.map((d) => <span key={d} className="text-sm font-normal first-letter:uppercase">{d}</span>)}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

const porTamano = (a: MesaSala, b: MesaSala) => (a.asientos ?? 99) - (b.asientos ?? 99) || a.numero - b.numero;

/** Primero las que sirven; las demás quedan a la mano por si recepción junta mesas o ya se van a desocupar. */
function PorGrupos({ mesas, sirve, titulo, ...resto }: { mesas: Opcion[]; sirve: (m: Opcion) => boolean; titulo: string; elegida: number | null; ocupado: boolean; bloqueaApartadas?: boolean; onElegir: (m: MesaSala) => void }) {
  const [si, no] = [mesas.filter(sirve).sort(porTamano), mesas.filter((m) => !sirve(m)).sort((a, b) => a.numero - b.numero)];
  return (
    <>
      {si.length > 0 && <div><h3 className="mb-3 font-semibold">{titulo}</h3><Mesas {...resto} mesas={si} /></div>}
      {no.length > 0 && <div><h3 className="mb-3 font-semibold">{si.length ? "Las demás" : "No hay una libre donde quepan. Las demás:"}</h3><Mesas {...resto} mesas={no} /></div>}
    </>
  );
}

export function HojaDarMesa({ abierta, onCerrar, recepcion: rec, mostrador, reserva: r, esHoy }: Comun & { reserva: Reserva; esHoy: boolean }) {
  const [error, setError] = useState("");
  async function dar(m: number | null) {
    const hecho = await mostrador.hacer("recepcion_dar_mesa", { p_reserva: r.id, p_mesa: m });
    if (!hecho.ok) return setError(hecho.mensaje);
    onCerrar();
  }
  // Lo ocupado que se conoce es de este momento.
  const mesas = rec.mesas.map((m) => ({ ...m, ocupada: esHoy && m.ocupada, apartada: apartadaPara(rec, m.id, r, r.id)?.hora }));
  return (
    <Hoja abierta={abierta} titulo={`Mesa para ${r.nombre}`} onCerrar={onCerrar}>
      <div className="grid gap-5">
        <p className="text-lg">{hora12(r.hora)}, {personasDe(r.personas)}. Prefieren: {r.zona.toLowerCase()}.</p>
        <Falla>{error}</Falla>
        <PorGrupos titulo="Les quedan" mesas={mesas} sirve={(m) => !m.apartada && !m.ocupada && cabe(m, r.personas)} elegida={r.mesa_id} ocupado={mostrador.ocupado} bloqueaApartadas onElegir={(m) => void dar(m.id)} />
        {r.mesa_id && !rec.por_mesas && <button type="button" disabled={mostrador.ocupado} onClick={() => void dar(null)} className={`${ENLACE} justify-self-start`}>Quitar la mesa</button>}
      </div>
    </Hoja>
  );
}

type PropsSentar = Comun & {
  quien: { nombre: string; personas: number }; sugerida: number | null; reservaId?: string; yaEspera: boolean;
  onElegir: (mesa: number | null) => Promise<ResultadoMostrador>; onSeFue?: () => Promise<ResultadoMostrador>;
};

/** Al elegir la mesa se abre su cuenta, con el anticipo ya abonado. */
export function HojaSentar({ abierta, onCerrar, recepcion: rec, local, mostrador, quien, sugerida, reservaId, yaEspera, onElegir, onSeFue }: PropsSentar) {
  const [error, setError] = useState("");
  const m = ahoraEn(local.zonaHoraria).minuto;
  const ahora = { fecha: rec.hoy, hora: `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}` };
  const suya = rec.mesas.find((m) => m.id === sugerida);
  const libres = rec.mesas.filter((m) => !m.ocupada && m.id !== sugerida).map((m) => ({ ...m, apartada: apartadaPara(rec, m.id, ahora, reservaId)?.hora }));
  async function listo(tarea: Promise<ResultadoMostrador>, texto: string) {
    const r = await tarea;
    if (!r.ok) return setError(r.mensaje);
    onCerrar();
    mostrador.avisar({ texto });
  }
  const sentar = (m: MesaSala) => listo(onElegir(m.id), `${quien.nombre} está en la mesa ${m.numero}. Ya puede pedir.`);
  return (
    <Hoja abierta={abierta} titulo={`Sentar a ${quien.nombre}`} onCerrar={onCerrar}>
      <div className="grid gap-5">
        <p className="text-lg">Son {quien.personas}. Al elegir la mesa se abre su cuenta.</p>
        <Falla>{error}</Falla>
        {suya && (suya.ocupada ? <p className="rounded-lg bg-niebla p-4 font-semibold">Su mesa era la {suya.numero}, pero sigue ocupada.</p>
          : <Boton disabled={mostrador.ocupado} onClick={() => void sentar(suya)} className="w-full">Sentar en la mesa {suya.numero}</Boton>)}
        {libres.length ? <PorGrupos titulo={suya && !suya.ocupada ? "O en otra mesa libre" : "Mesas libres donde caben"} mesas={libres} sirve={(m) => !m.apartada && cabe(m, quien.personas)} elegida={null} ocupado={mostrador.ocupado} onElegir={(m) => void sentar(m)} /> : <p className="text-lg text-suave">No hay mesas libres.</p>}
        {!yaEspera && <button type="button" disabled={mostrador.ocupado} onClick={() => void listo(onElegir(null), `${quien.nombre} espera mesa.`)} className={`${SUAVE} w-full`}>Que espere su mesa</button>}
        {onSeFue && <button type="button" disabled={mostrador.ocupado} onClick={() => void listo(onSeFue(), `${quien.nombre} salió de la lista.`)} className={`${ENLACE} justify-self-start`}>Ya no quiso esperar</button>}
      </div>
    </Hoja>
  );
}
