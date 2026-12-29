"use client";

import { type FormEvent, type ReactNode, useRef, useState } from "react";
import { hora12 } from "@/modulos/sucursal/horario";
import { ACCION, Boton, OPCION } from "@/ui/boton";
import { atributos, Campo, Falla, Hoja } from "@/ui/hoja";
import { Mesa } from "@/ui/mesa";
import { type Accion, DURACIONES, esquemaMesa, type MesaPanel, type QuienCobra, type ResultadoPanel, type Sala } from "./datos";

export type Hacer = (a: Accion) => Promise<ResultadoPanel>;
type Props = { sala: Sala; ocupado: boolean; hacer: Hacer };

const asientos = (n: number) => (n === 1 ? "1 asiento" : `${n} asientos`);

export function Mesas({ sala, cobro, ocupado, hacer, encabezado }: Props & { cobro?: QuienCobra; encabezado: ReactNode }) {
  /** Al cerrar sigue montada, para que el foco regrese a su botón. */
  const [hoja, setHoja] = useState<{ mesa: MesaPanel | null; visible: boolean; vez: number }>();
  const abrir = (mesa: MesaPanel | null) => setHoja((h) => ({ mesa, visible: true, vez: (h?.vez ?? 0) + 1 }));
  const activas = sala.mesas.filter((m) => m.activa);
  const sinDatos = activas.filter((m) => !m.asientos);
  const quitadas = sala.mesas.filter((m) => !m.activa);
  const zonas = [...sala.zonas, ...new Set(activas.map((m) => m.zona).filter((z) => z && !sala.zonas.includes(z)))] as string[];
  const grupo = (titulo: string, mesas: MesaPanel[], ayuda?: string) => mesas.length > 0 && (
    <section key={titulo} aria-label={titulo}>
      <h2 className="text-2xl leading-tight font-bold">{titulo}</h2>
      <p className="mt-1 text-lg text-suave">{ayuda ?? `${mesas.length === 1 ? "1 mesa" : `${mesas.length} mesas`}, ${asientos(mesas.reduce((t, m) => t + (m.asientos ?? 0), 0))}`}</p>
      <ul className="mt-5 flex flex-wrap items-start gap-x-8 gap-y-7">
        {mesas.map((m) => (
          <li key={m.id}>
            <Mesa numero={m.numero} asientos={m.asientos} color={!m.asientos && m.activa ? "acento" : m.activa && m.reservable ? "oscura" : "clara"} etiqueta={`Editar mesa ${m.numero}`} onAbrir={() => abrir(m)} />
            {m.nombre && m.nombre !== m.zona && <p className="mt-1.5 max-w-36 text-sm leading-snug text-suave wrap-anywhere">{m.nombre}</p>}
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <>
      {encabezado}
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-5 px-5 pt-4 pb-8 md:px-8">
        <h1 className="text-[clamp(2.375rem,6vw,4.5rem)] leading-none font-bold tracking-[-.03em]">Caben {activas.reduce((t, m) => t + (m.asientos ?? 0), 0)} personas</h1>
        <Boton onClick={() => abrir(null)} className="orilla">Agregar una mesa</Boton>
      </div>
      {sala.sin_mesa > 0 && (
        <p className="bg-oscuro px-5 py-5 text-lg leading-snug text-white md:px-8">
          <strong className="block text-[1.75rem] leading-tight tracking-[-.01em]">{sala.sin_mesa === 1 ? "Hay 1 reservación sin mesa" : `Hay ${sala.sin_mesa} reservaciones sin mesa`}</strong> No hay una libre donde quepan. Recepción puede asignarla o llamarles.
        </p>
      )}
      <div className="grid grid-cols-1 items-start gap-x-16 gap-y-14 px-5 pt-8 pb-14 md:px-8 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <div className="grid grid-cols-1 gap-11">
          {activas.some((m) => m.asientos && !m.reservable) && <p className="-mb-5 text-suave">Toca una mesa para cambiarla. En gris, las que no se reservan.</p>}
          {grupo("Completa estas mesas", sinDatos, "Se ofrecen para reservar cuando digas cuántos asientos tienen.")}
          {zonas.map((z) => grupo(z, activas.filter((m) => m.asientos && m.zona === z)))}
          {grupo("Sin zona", activas.filter((m) => m.asientos && !m.zona))}
          {!activas.length && <p className="text-lg">Todavía no hay mesas. Agrega la primera con su número y sus asientos.</p>}
          {grupo("Desactivadas", quitadas, "Nadie puede usarlas. Su historial se conserva.")}
        </div>
        <div className="grid grid-cols-1 gap-14">
          <Tiempo sala={sala} hacer={hacer} />
          {cobro && <Cobro cobro={cobro} hacer={hacer} />}
        </div>
      </div>
      {hoja && <HojaMesa key={hoja.vez} abierta={hoja.visible} mesa={hoja.mesa} sala={sala} ocupado={ocupado} hacer={hacer} onCerrar={() => setHoja((h) => h && { ...h, visible: false })} />}
    </>
  );
}

function Tiempo({ sala, hacer }: Omit<Props, "ocupado">) {
  const [error, setError] = useState("");
  async function elegir(minutos: number) {
    const r = await hacer({ tipo: "apartar", minutos });
    setError(r.ok ? "" : r.mensaje);
  }
  return (
    <section aria-label="Reservaciones" className="grid gap-4">
      <fieldset className="min-w-0">
        <legend className="mb-4 text-2xl leading-tight font-bold">¿Cuánto tiempo se aparta una mesa?</legend>
        <div className="grid grid-cols-2">
          {DURACIONES.map((d) => (
            <label key={d.minutos} className={`${OPCION} justify-center px-3 text-center text-base font-semibold`}>
              <input type="radio" name="dura" className="sr-only" checked={sala.dura === d.minutos} onChange={() => void elegir(d.minutos)} />{d.texto}
            </label>
          ))}
        </div>
      </fieldset>
      <Falla>{error}</Falla>
      <p className="text-lg leading-snug">
        {sala.dura
          ? <>Si alguien reserva a las 2 p.m., esa mesa se vuelve a ofrecer <strong>a las {hora12(`${14 + sala.dura / 60}:00`)}</strong></>
          : <>Cada mesa se reserva <strong>una vez en la comida y una en la cena</strong>. La cena empieza a las 6 p.m.</>}
      </p>
      <p className="leading-snug text-suave">Si se quedan más tiempo, recepción recibe un aviso media hora antes de la siguiente reservación y puede cambiarla de mesa. Lo ya reservado no se mueve al cambiar este tiempo.</p>
    </section>
  );
}

function Cobro({ cobro, hacer }: { cobro: QuienCobra; hacer: Hacer }) {
  const [error, setError] = useState("");
  async function elegir(mesero: boolean) {
    const r = await hacer({ tipo: "cobro", mesero });
    setError(r.ok ? "" : r.mensaje);
  }
  return (
    <section aria-label="Cobro" className="grid gap-4">
      <fieldset className="min-w-0">
        <legend className="mb-4 text-2xl leading-tight font-bold">¿Quién cobra las mesas?</legend>
        <div className="grid grid-cols-2">
          {[true, false].map((m) => (
            <label key={String(m)} className={`${OPCION} justify-center px-3 text-center text-base font-semibold`}>
              <input type="radio" name="cobra" className="sr-only" checked={cobro.mesero === m} onChange={() => void elegir(m)} />{m ? "Meseros y caja" : "Solo caja"}
            </label>
          ))}
        </div>
      </fieldset>
      <Falla>{error}</Falla>
      <p className="text-lg leading-snug">
        {cobro.mesero ? "El mesero cobra en la mesa y entrega el efectivo en caja antes del corte." : <>Los meseros no manejan dinero. Cuando alguien quiere pagar, <strong>suena en caja</strong> y su celular le dice que pase ahí.</>}
      </p>
      {!cobro.mesero && !cobro.hay_caja && <p className="text-lg leading-snug font-bold text-acento">Nadie tiene cuenta de caja todavía. Pídela a quien administra tu página; mientras, cobra tú en la pantalla de mostrador.</p>}
      <p className="leading-snug text-suave">El encargado y tú siempre pueden cobrar.</p>
    </section>
  );
}

type PropsHoja = Props & { abierta: boolean; mesa: MesaPanel | null; onCerrar: () => void };

function HojaMesa({ abierta, mesa, sala, ocupado, hacer, onCerrar }: PropsHoja) {
  const siguiente = Math.max(0, ...sala.mesas.map((m) => m.numero)) + 1;
  const [numero, setNumero] = useState(String(mesa?.numero ?? siguiente));
  const [lugares, setLugares] = useState(mesa?.asientos ? String(mesa.asientos) : "");
  const [zona, setZona] = useState(mesa?.zona ?? sala.zonas[0] ?? "");
  const [fallas, setFallas] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [hecha, setHecha] = useState("");
  const form = useRef<HTMLFormElement>(null);

  async function guardar(f: FormData, activa: boolean, otra = false) {
    const datos = { id: mesa?.id ?? null, numero: Number(numero), nombre: String(f.get("nombre")), asientos: Number(lugares), zona, reservable: f.get("reservable") === "on", activa };
    const r = esquemaMesa.safeParse(datos);
    setError("");
    setHecha("");
    if (!r.success) return setFallas(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message]).reverse()));
    setFallas({});
    const res = await hacer({ tipo: "mesa", datos });
    if (!res.ok) return setError(res.mensaje);
    if (!otra) return onCerrar();
    setHecha(`Guardada la mesa ${numero}.`);
    setNumero(String(Math.max(siguiente, Number(numero) + 1)));
  }
  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void guardar(new FormData(e.currentTarget), true);
  }
  const soloNumeros = (v: string) => v.replace(/\D/g, "");
  return (
    <Hoja abierta={abierta} titulo={mesa ? `Mesa ${mesa.numero}` : "Agregar una mesa"} onCerrar={onCerrar}
      pie={(
        <>
          <Falla>{error}</Falla>
          <p role="status" className="text-lg font-bold empty:hidden">{hecha}</p>
          {!mesa && <button type="button" onClick={() => void guardar(new FormData(form.current!), true, true)} disabled={ocupado} className={`${ACCION} justify-self-start`}>Guardar y agregar otra</button>}
          <Boton barra type="submit" form="f-mesa" disabled={ocupado}>{ocupado ? "Guardando" : mesa && !mesa.activa ? "Guardar y volver a usarla" : "Guardar"}</Boton>
        </>
      )}
    >
      <form id="f-mesa" ref={form} onSubmit={enviar} noValidate className="grid gap-5">
        <div className="grid grid-cols-2 gap-3">
          <Campo id="m-numero" etiqueta="Número" falla={fallas.numero}><input {...atributos("m-numero", fallas.numero)} inputMode="numeric" autoComplete="off" maxLength={4} value={numero} onChange={(e) => { setNumero(soloNumeros(e.target.value)); setError(""); }} /></Campo>
          <Campo id="m-asientos" etiqueta="Asientos" falla={fallas.asientos}><input {...atributos("m-asientos", fallas.asientos)} inputMode="numeric" autoComplete="off" maxLength={2} value={lugares} onChange={(e) => setLugares(soloNumeros(e.target.value))} /></Campo>
        </div>
        <fieldset className="min-w-0">
          <legend className="mb-2 font-bold">Zona</legend>
          <div className="grid grid-cols-2">
            {sala.zonas.map((z) => <label key={z} className={`${OPCION} justify-center px-3 text-center text-base font-semibold`}><input type="radio" name="zona" value={z} checked={zona === z} onChange={() => setZona(z)} className="sr-only" />{z}</label>)}
          </div>
          {fallas.zona && <p className="mt-2 font-bold text-error">{fallas.zona}</p>}
        </fieldset>
        <Campo id="m-nombre" etiqueta="Seña para ubicarla (opcional)" falla={fallas.nombre}><input {...atributos("m-nombre", fallas.nombre)} name="nombre" autoComplete="off" maxLength={40} defaultValue={mesa?.nombre ?? ""} placeholder="Junto a la ventana" /></Campo>
        <label className="flex items-start gap-3 py-2 text-lg leading-snug">
          <input type="checkbox" name="reservable" defaultChecked={mesa?.reservable ?? true} className="mt-0.5 size-6 shrink-0 accent-oscuro" />
          <span>Se puede reservar<span className="block text-base text-suave">Sin marcar, queda para quien llega sin reservación.</span></span>
        </label>
        <p className="text-suave">{mesa ? "Su QR sigue siendo el mismo." : "Su código se crea al guardar. Para que los clientes pidan desde ahí, falta imprimir su QR: pídelo a quien administra tu página."}</p>
        {mesa?.activa && <button type="button" onClick={() => void guardar(new FormData(form.current!), false)} disabled={ocupado} className={`${ACCION} justify-self-start`}>Desactivar esta mesa</button>}
      </form>
    </Hoja>
  );
}
