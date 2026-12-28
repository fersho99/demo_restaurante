"use client";

import { type FormEvent, useState } from "react";
import { hora12 } from "@/modulos/sucursal/horario";
import { Boton } from "@/ui/boton";
import { atributos, Campo, Falla, Hoja } from "@/ui/hoja";
import { type Accion, DURACIONES, esquemaMesa, type MesaPanel, type ResultadoPanel, type Sala } from "./datos";

export type Hacer = (a: Accion) => Promise<ResultadoPanel>;
type Props = { sala: Sala; ocupado: boolean; hacer: Hacer };

const OPCION = "flex min-h-13 cursor-pointer items-center justify-center rounded-xl px-3 text-center font-semibold transition-colors duration-150 has-checked:bg-oscuro has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-oscuro";
const asientos = (n: number) => (n === 1 ? "1 asiento" : `${n} asientos`);

export function Mesas({ sala, ocupado, hacer }: Props) {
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
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        {mesas.map((m) => (
          <li key={m.id}>
            <button type="button" onClick={() => abrir(m)} aria-label={`Editar mesa ${m.numero}`} className={`grid h-full min-h-28 w-full content-start gap-1 rounded-2xl p-4 text-left leading-snug ${m.activa ? "bg-white shadow-suave" : "bg-niebla"}`}>
              <span className="text-3xl leading-none font-bold tabular-nums">{m.numero}</span>
              <span className={m.asientos ? "" : "font-semibold text-error"}>{m.asientos ? asientos(m.asientos) : "Faltan sus asientos"}</span>
              {m.nombre && m.nombre !== m.zona && <span className="text-suave wrap-anywhere">{m.nombre}</span>}
              {m.activa && !m.reservable && <span className="text-suave">Sin reservación</span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <>
      <header className="mt-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <h1 className="text-[clamp(2.25rem,6vw,4rem)] leading-none font-bold tracking-tight">Caben {activas.reduce((t, m) => t + (m.asientos ?? 0), 0)} personas</h1>
        <Boton onClick={() => abrir(null)} className="rounded-xl max-sm:w-full">Agregar una mesa</Boton>
      </header>
      {sala.sin_mesa > 0 && (
        <p className="mt-6 max-w-3xl rounded-2xl bg-oscuro p-5 text-lg leading-snug text-white">
          <strong>{sala.sin_mesa === 1 ? "Hay 1 reservación sin mesa." : `Hay ${sala.sin_mesa} reservaciones sin mesa.`}</strong> No hay una libre donde quepan. Recepción puede asignarla o llamarles.
        </p>
      )}
      <div className="mt-10 grid grid-cols-1 items-start gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <div className="grid grid-cols-1 gap-10">
          {grupo("Completa estas mesas", sinDatos, "Se ofrecen para reservar cuando digas cuántos asientos tienen.")}
          {zonas.map((z) => grupo(z, activas.filter((m) => m.asientos && m.zona === z)))}
          {grupo("Sin zona", activas.filter((m) => m.asientos && !m.zona))}
          {!activas.length && <p className="text-lg">Todavía no hay mesas. Agrega la primera con su número y sus asientos.</p>}
          {grupo("Desactivadas", quitadas, "Nadie puede usarlas. Su historial se conserva.")}
        </div>
        <Tiempo sala={sala} hacer={hacer} />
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
        <div className="grid grid-cols-2 gap-2.5">
          {DURACIONES.map((d) => (
            <label key={d.minutos} className={`${OPCION} bg-niebla`}>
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

type PropsHoja = Props & { abierta: boolean; mesa: MesaPanel | null; onCerrar: () => void };

function HojaMesa({ abierta, mesa, sala, ocupado, hacer, onCerrar }: PropsHoja) {
  const siguiente = Math.max(0, ...sala.mesas.map((m) => m.numero)) + 1;
  const [numero, setNumero] = useState(String(mesa?.numero ?? siguiente));
  const [lugares, setLugares] = useState(mesa?.asientos ? String(mesa.asientos) : "");
  const [zona, setZona] = useState(mesa?.zona ?? sala.zonas[0] ?? "");
  const [fallas, setFallas] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [hecha, setHecha] = useState("");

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
    const boton = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    void guardar(new FormData(e.currentTarget), boton?.value !== "quitar", boton?.value === "otra");
  }
  const soloNumeros = (v: string) => v.replace(/\D/g, "");
  return (
    <Hoja abierta={abierta} titulo={mesa ? `Mesa ${mesa.numero}` : "Agregar una mesa"} onCerrar={onCerrar}>
      <form onSubmit={enviar} noValidate className="grid gap-5">
        <div className="grid grid-cols-2 gap-3">
          <Campo id="m-numero" etiqueta="Número" falla={fallas.numero}><input {...atributos("m-numero", fallas.numero)} inputMode="numeric" autoComplete="off" maxLength={4} value={numero} onChange={(e) => { setNumero(soloNumeros(e.target.value)); setError(""); }} /></Campo>
          <Campo id="m-asientos" etiqueta="Asientos" falla={fallas.asientos}><input {...atributos("m-asientos", fallas.asientos)} inputMode="numeric" autoComplete="off" maxLength={2} value={lugares} onChange={(e) => setLugares(soloNumeros(e.target.value))} /></Campo>
        </div>
        <fieldset className="min-w-0">
          <legend className="mb-2 font-semibold">Zona</legend>
          <div className="grid grid-cols-2 gap-2.5">
            {sala.zonas.map((z) => <label key={z} className={`${OPCION} bg-niebla`}><input type="radio" name="zona" value={z} checked={zona === z} onChange={() => setZona(z)} className="sr-only" />{z}</label>)}
          </div>
          {fallas.zona && <p className="mt-2 font-semibold text-error">{fallas.zona}</p>}
        </fieldset>
        <Campo id="m-nombre" etiqueta="Seña para ubicarla (opcional)" falla={fallas.nombre}><input {...atributos("m-nombre", fallas.nombre)} name="nombre" autoComplete="off" maxLength={40} defaultValue={mesa?.nombre ?? ""} placeholder="Junto a la ventana" /></Campo>
        <label className="flex items-start gap-3 py-2 text-lg leading-snug">
          <input type="checkbox" name="reservable" defaultChecked={mesa?.reservable ?? true} className="mt-0.5 size-6 shrink-0 accent-oscuro" />
          <span>Se puede reservar<span className="block text-base text-suave">Sin marcar, queda para quien llega sin reservación.</span></span>
        </label>
        <Falla>{error}</Falla>
        <p role="status" className="font-semibold empty:hidden">{hecha}</p>
        <div className="grid gap-2.5">
          <Boton type="submit" disabled={ocupado} className="w-full">{ocupado ? "Guardando" : mesa && !mesa.activa ? "Guardar y volver a usarla" : "Guardar"}</Boton>
          {!mesa && <button type="submit" value="otra" disabled={ocupado} className="min-h-12 rounded-lg bg-niebla px-4 font-semibold disabled:opacity-60">Guardar y agregar otra</button>}
          {mesa?.activa && <button type="submit" value="quitar" disabled={ocupado} className="min-h-11 justify-self-start underline underline-offset-5 disabled:opacity-60">Desactivar esta mesa</button>}
        </div>
        <p className="text-suave">{mesa ? "Su QR sigue siendo el mismo." : "Su código se crea al guardar. Para que los clientes pidan desde ahí, falta imprimir su QR: pídelo a quien administra tu página."}</p>
      </form>
    </Hoja>
  );
}
