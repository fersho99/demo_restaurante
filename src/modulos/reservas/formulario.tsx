"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { type FormEvent, type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { pesos } from "@/lib/formato";
import { enlaceWhatsApp } from "@/lib/whatsapp";
import { PagoSimulado, type Respuesta } from "@/modulos/pago/simulado";
import { hora12, type Horario } from "@/modulos/sucursal/horario";
import { Boton } from "@/ui/boton";
import { enviarReserva } from "./acciones";
import { type FalloReserva, mensajeReserva, MAXIMO_PERSONAS, type ReservaHecha, type ResultadoReserva, textoPersonas } from "./datos";
import { fechaEn, fechaLarga, horasPara, libresEn, type LugaresDelDia, sumarDias } from "./horas";

type Props = { negocio: string; whatsapp: string; telefono: string; zonas: string[]; zonaHoraria: string; horarios: Horario[]; conAnticipo: boolean; condiciones: string };

const CAMBIO = { initial: { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -8 }, transition: { duration: 0.28, ease: [0.23, 1, 0.32, 1] } } as const;
const sinCambios = () => () => {};
const espera = (ms: number) => new Promise((listo) => setTimeout(listo, ms));

/** El formulario y su confirmación comparten la tarjeta. */
export function FormularioReserva(props: Props) {
  const [hecha, setHecha] = useState<ReservaHecha>();
  return (
    <AnimatePresence mode="wait" initial={false}>
      {hecha ? (
        <m.div key="hecha" {...CAMBIO}><Confirmacion reserva={hecha} {...props} onOtra={() => setHecha(undefined)} /></m.div>
      ) : (
        <m.div key="formulario" {...CAMBIO}><Formulario {...props} onHecha={setHecha} /></m.div>
      )}
    </AnimatePresence>
  );
}

function Formulario({ telefono, zonas, zonaHoraria, horarios, conAnticipo, condiciones, onHecha }: Props & { onHecha: (r: ReservaHecha) => void }) {
  // La página es estática: "hoy" se sabe hasta que abre en el navegador.
  const hoy = useSyncExternalStore(sinCambios, () => fechaEn(zonaHoraria), () => "");
  const [fecha, setFecha] = useState("");
  const [personas, setPersonas] = useState(0);
  const [lugares, setLugares] = useState<LugaresDelDia & { fecha: string }>();
  const delDia = lugares?.fecha === fecha ? lugares : undefined;
  /** Un grupo más grande que la mesa más grande se arregla por teléfono. */
  const tope = Math.min(MAXIMO_PERSONAS, lugares?.maximo ?? MAXIMO_PERSONAS);
  const horas = fecha ? horasPara(fecha, horarios, zonaHoraria) : undefined;
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<FalloReserva>();
  /** Con valor, la tarjeta muestra el pago en lugar de los datos. El total lo dice la base. */
  const [anticipo, setAnticipo] = useState<{ total: number; personas: number }>();
  const [tarjeta, setTarjeta] = useState<Respuesta>("aprobado");
  const tituloPago = useRef<HTMLHeadingElement>(null);
  const formulario = useRef<HTMLFormElement>(null);
  const clave = useRef("");
  const enfocar = useRef(false);

  useEffect(() => {
    if (!error || !enfocar.current) return;
    enfocar.current = false;
    formulario.current?.querySelector<HTMLElement>("[aria-invalid=true], [data-falla], [data-error]")?.focus();
  }, [error]);

  useEffect(() => {
    if (!anticipo) return;
    tituloPago.current?.focus({ preventScroll: true });
    tituloPago.current?.scrollIntoView({ block: "nearest" });
  }, [anticipo]);

  /** Si falla, se ofrecen todas: la base vuelve a revisar antes de guardar. */
  const leerLugares = (dia: string) => {
    if (dia) void fetch(`/api/reservas?fecha=${dia}`, { cache: "no-store" }).then(async (r) => { if (r.ok) setLugares({ fecha: dia, ...(await r.json()) }); }).catch(() => {});
  };

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (enviando) return;
    const f = new FormData(e.currentTarget);
    const texto = (n: string) => String(f.get(n) ?? "");
    // La misma clave en cada intento: si se cae la conexión, no se reserva dos veces.
    clave.current ||= crypto.randomUUID();
    setEnviando(true);
    setError(undefined);
    let r: ResultadoReserva;
    try {
      // Un pago real tarda en responder: la simulación también.
      [r] = await Promise.all([enviarReserva({
        clave: clave.current,
        nombre: texto("nombre"),
        telefono: texto("telefono"),
        personas,
        fecha: texto("fecha"),
        hora: texto("hora"),
        zona: texto("zona"),
        aviso: (f.get("aviso") === "on") as true,
        pago: anticipo && { anticipo: anticipo.total, respuesta: tarjeta },
      }), anticipo && espera(1200)]);
    } catch {
      r = { ok: false, mensaje: "No hay conexión. Intenta de nuevo; tu reservación no se va a duplicar." };
    }
    setEnviando(false);
    if (r.ok) return onHecha(r.reserva);
    if (r.anticipo) setAnticipo({ total: r.anticipo, personas });
    if (r.campos) setAnticipo(undefined);
    if (r.campos?.hora) leerLugares(fecha);
    if (!r.mensaje) return;
    enfocar.current = true;
    setError(r);
  }

  const fallas = error?.campos;
  /** Al corregir un campo se quita su aviso, sin esperar a enviar otra vez. */
  function corregir(e: FormEvent<HTMLFormElement>) {
    const { name } = e.target as HTMLInputElement;
    if (!error?.campos?.[name]) return;
    const campos = { ...error.campos };
    delete campos[name];
    setError(Object.keys(campos).length ? { ...error, campos } : undefined);
  }
  const campo = (nombre: string) => ({
    id: `reserva-${nombre}`,
    name: nombre,
    className: "campo",
    "aria-invalid": !!fallas?.[nombre] || undefined,
    "aria-describedby": fallas?.[nombre] ? `reserva-${nombre}-error` : undefined,
  });

  return (
    <form ref={formulario} onSubmit={enviar} onChange={corregir} noValidate aria-label="Reservar mesa" className="grid grid-cols-1 gap-5">
      <div hidden={!!anticipo} className="grid gap-5 [&[hidden]]:hidden">
      <div className="grid gap-5 sm:grid-cols-2">
        <Campo nombre="nombre" etiqueta="Nombre completo" fallas={fallas}>
          <input {...campo("nombre")} autoComplete="name" maxLength={80} />
        </Campo>
        <Campo nombre="telefono" etiqueta="Teléfono (WhatsApp)" fallas={fallas}>
          <input {...campo("telefono")} type="tel" inputMode="tel" autoComplete="tel-national" placeholder="662 123 4567" maxLength={20} />
        </Campo>
      </div>
      <div className="grid gap-5 sm:grid-cols-[1fr_1.25fr_1.25fr] sm:gap-3">
        <Campo nombre="personas" etiqueta="Personas" fallas={fallas}>
          <select {...campo("personas")} value={personas || ""} onChange={(e) => setPersonas(Number(e.target.value))}>
            <option value="" disabled>Elige</option>
            {Array.from({ length: MAXIMO_PERSONAS }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
          </select>
        </Campo>
        <Campo nombre="fecha" etiqueta="Fecha" fallas={fallas}>
          <input {...campo("fecha")} type="date" min={hoy || undefined} max={hoy ? sumarDias(hoy, 90) : undefined} value={fecha} onChange={(e) => { setFecha(e.target.value); leerLugares(e.target.value); }} />
        </Campo>
        <Campo nombre="hora" etiqueta="Hora" fallas={fallas}>
          <select key={horas?.join()} {...campo("hora")} defaultValue="">
            <option value="" disabled>{!horas ? "Primero elige la fecha" : horas.length ? "Elige la hora" : "Sin horario ese día"}</option>
            {horas?.map((h) => {
              const libres = libresEn(delDia, h);
              const llena = libres < Math.max(personas, 1);
              return <option key={h} value={h} disabled={llena}>{hora12(h)}{llena && (libres > 0 ? `, solo hasta ${libres}` : ", lleno")}</option>;
            })}
          </select>
        </Campo>
        <p className="-mt-2 text-suave sm:col-span-full">¿Son más de {tope}? <a href={`tel:+52${telefono}`} className="inline-block py-1 underline underline-offset-4">Llámanos</a> y lo arreglamos.</p>
      </div>
      <Opciones nombre="zona" titulo="Zona preferida" fallas={fallas} className="grid-cols-2" opciones={zonas.map((z) => ({ valor: z, texto: z }))} />
      <div>
        <label className="flex items-start gap-3 py-2">
          <input type="checkbox" name="aviso" className="mt-0.5 size-6 shrink-0 accent-oscuro" aria-invalid={!!fallas?.aviso || undefined} aria-describedby={fallas?.aviso ? "reserva-aviso-error" : undefined} />
          <span>
            Leí y acepto el <a href="/aviso-de-privacidad" target="_blank" className="underline underline-offset-4">aviso de privacidad</a>.
          </span>
        </label>
        <TextoError nombre="aviso" fallas={fallas} />
      </div>
      </div>
      {anticipo && (
        <>
          <div>
            <h3 ref={tituloPago} tabIndex={-1} className="scroll-mt-28 font-titulo text-3xl leading-tight outline-none lg:text-4xl">Paga tu anticipo</h3>
            <p className="mt-2 text-lg text-suave">{pesos(anticipo.total)} por {textoPersonas(anticipo.personas)}. {condiciones}</p>
          </div>
          <PagoSimulado elegida={tarjeta} onElegir={setTarjeta} deshabilitado={enviando} />
        </>
      )}
      {error && !fallas && <p role="alert" tabIndex={-1} data-error className="rounded-lg bg-error/10 p-4 font-semibold text-error">{error.mensaje}</p>}
      <Boton type="submit" disabled={enviando} className="w-full">{anticipo ? (enviando ? "Procesando el pago" : `Pagar ${pesos(anticipo.total)}`) : enviando ? "Revisando tu reservación" : conAnticipo ? "Continuar al anticipo" : "Reservar mesa"}</Boton>
      {anticipo && <button type="button" disabled={enviando} onClick={() => { setError(undefined); setAnticipo(undefined); }} className="min-h-11 justify-self-center underline underline-offset-5 disabled:opacity-60">Cambiar mis datos</button>}
    </form>
  );
}

function Confirmacion({ reserva: r, negocio, whatsapp, condiciones, onOtra }: Props & { reserva: ReservaHecha; onOtra: () => void }) {
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titulo.current?.focus({ preventScroll: true });
    titulo.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const datos = [["A nombre de", r.nombre], ["Personas", textoPersonas(r.personas)], ["Fecha", fechaLarga(r.fecha)], ["Hora", hora12(r.hora)], ["Zona preferida", r.zona], ...(r.anticipo ? [["Anticipo simulado", pesos(r.anticipo)]] : [])];
  return (
    <div className="grid gap-6 py-4">
      <svg viewBox="0 0 48 48" aria-hidden className="size-14 fill-none stroke-sobre-acento stroke-[3.5] [stroke-linecap:round] [stroke-linejoin:round]">
        <circle cx="24" cy="24" r="24" className="fill-acento stroke-none" />
        <m.path d="M14.5 24.5l6.5 6.5 12.5-14" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.4, delay: 0.2, ease: "easeOut" }} />
      </svg>
      <div>
        <h3 ref={titulo} tabIndex={-1} className="scroll-mt-28 font-titulo text-3xl leading-tight outline-none lg:text-4xl">Recibimos tu reservación</h3>
        <p className="mt-2 text-lg text-suave">Es la número {r.folio}. Falta que el restaurante la confirme.</p>
      </div>
      <dl className="grid gap-3 rounded-2xl bg-papel p-5 text-lg">
        {datos.map(([nombre, valor]) => (
          <div key={nombre} className="flex justify-between gap-6">
            <dt className="text-suave">{nombre}</dt>
            <dd className="text-right font-semibold first-letter:uppercase">{valor}</dd>
          </div>
        ))}
      </dl>
      {r.anticipo > 0 && condiciones && <p className="text-lg">{condiciones}</p>}
      <div className="grid gap-2">
        <Boton href={enlaceWhatsApp(whatsapp, mensajeReserva(r, negocio))} target="_blank" rel="noopener noreferrer" className="w-full">Confirmar por WhatsApp</Boton>
        <button type="button" onClick={onOtra} className="min-h-11 underline underline-offset-5">Hacer otra reservación</button>
      </div>
    </div>
  );
}

type Fallas = Record<string, string> | undefined;

function Campo({ nombre, etiqueta, fallas, children }: { nombre: string; etiqueta: string; fallas: Fallas; children: ReactNode }) {
  return (
    <div className="grid min-w-0 content-start gap-2">
      <label htmlFor={`reserva-${nombre}`} className="font-semibold">{etiqueta}</label>
      {children}
      <TextoError nombre={nombre} fallas={fallas} />
    </div>
  );
}

type OpcionesProps = { nombre: string; titulo: string; fallas: Fallas; className: string; opciones: { valor: string; texto: string; leido?: string }[] };

function Opciones({ nombre, titulo, fallas, className, opciones }: OpcionesProps) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 font-semibold">{titulo}</legend>
      <div className={`grid gap-2 ${className}`}>
        {opciones.map((o) => (
          <label key={o.valor} className="grid min-h-13 cursor-pointer place-items-center rounded-lg bg-niebla px-2 text-center font-semibold transition-colors duration-150 has-checked:bg-oscuro has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-oscuro">
            <input type="radio" name={nombre} value={o.valor} aria-label={o.leido} data-falla={!!fallas?.[nombre] || undefined} aria-describedby={fallas?.[nombre] ? `reserva-${nombre}-error` : undefined} className="sr-only" />
            {o.texto}
          </label>
        ))}
      </div>
      <TextoError nombre={nombre} fallas={fallas} />
    </fieldset>
  );
}

function TextoError({ nombre, fallas }: { nombre: string; fallas: Fallas }) {
  const texto = fallas?.[nombre];
  return texto ? <p id={`reserva-${nombre}-error`} className="mt-1 font-semibold text-error">{texto}</p> : null;
}
