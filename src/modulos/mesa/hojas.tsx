"use client";

import Image from "next/image";
import { type FormEvent, useRef, useState } from "react";
import { pesos } from "@/lib/formato";
import { nuevaClave } from "@/modulos/pedido/carrito";
import { Boton } from "@/ui/boton";
import { Cantidad } from "@/ui/cantidad";
import { atributos, Campo, Falla, Hoja } from "@/ui/hoja";
import { enviarComanda, pedirAyuda, pedirCuenta, unirse, usarReservacion } from "./acciones";
import { type Alcance, type EstadoMesa, type EstadoUnido, type Fallo, type FormaPago, type Motivo, MOTIVOS, parteIgual, type Wifi } from "./datos";
import type { Mesa, Producto } from "./usar-mesa";

type Comun = { abierta: boolean; onCerrar: () => void };
type ConMesa = Comun & { codigo: string; mesa: Mesa };

export function HojaWifi({ abierta, onCerrar, wifi }: Comun & { wifi: NonNullable<Wifi> }) {
  const [copiada, setCopiada] = useState<boolean>();
  async function copiar() {
    try {
      await navigator.clipboard.writeText(wifi.clave!);
      setCopiada(true);
    } catch {
      // Sin https, o si el navegador no lo permite, queda seleccionada para copiarla a mano.
      const e = document.getElementById("clave-wifi");
      if (e) getSelection()?.selectAllChildren(e);
      setCopiada(false);
    }
  }
  return (
    <Hoja abierta={abierta} titulo="Wi-Fi" onCerrar={onCerrar}>
      <dl className="grid gap-5">
        <div>
          <dt className="text-suave">Red</dt>
          <dd className="text-xl font-bold break-words">{wifi.red}</dd>
        </div>
        {wifi.clave && (
          <div>
            <dt className="text-suave">Contraseña</dt>
            {/* Sin la letra de los títulos: su cero parece una "o". */}
            <dd id="clave-wifi" className="text-[1.75rem] leading-tight font-bold break-all select-all">{wifi.clave}</dd>
          </div>
        )}
      </dl>
      {wifi.clave ? (
        <>
          <Boton onClick={copiar} className="mt-6 w-full">{copiada ? "Contraseña copiada" : "Copiar contraseña"}</Boton>
          <p role="status" className="mt-3 text-suave">{copiada === false ? "Mantén presionada la contraseña para copiarla." : "Abre los ajustes de Wi-Fi de tu celular, elige la red y pégala."}</p>
        </>
      ) : <p className="mt-5 text-suave">Es una red abierta. Elígela en los ajustes de Wi-Fi de tu celular.</p>}
    </Hoja>
  );
}

export function HojaUnirse({ abierta, onCerrar, codigo, mesa, onUnido }: ConMesa & { onUnido: (cuenta: number) => void }) {
  const [error, setError] = useState<Fallo>();
  const llave = useRef("");
  const { estado } = mesa;
  const nombres = estado.fase === "abierta" ? estado.comensales.map((c) => c.nombre) : [];

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const nombre = String(new FormData(e.currentTarget).get("nombre") ?? "");
    // La misma llave en cada intento: si la respuesta se pierde, no entra dos veces.
    llave.current ||= nuevaClave();
    setError(undefined);
    const r = await mesa.ejecutar(() => unirse(codigo, llave.current, nombre));
    if (!r.ok) {
      setError(r);
      return document.getElementById("nombre-comensal")?.focus();
    }
    llave.current = "";
    if (r.estado?.fase === "abierta") onUnido(r.estado.cuenta);
  }
  const falla = error?.campos?.nombre;
  return (
    <Hoja abierta={abierta} titulo="¿Cómo te llamas?" onCerrar={onCerrar}>
      <form onSubmit={enviar} noValidate className="grid gap-5">
        <p className="text-suave">
          {nombres.length ? `${lista(nombres)} ya ${nombres.length > 1 ? "están" : "está"} en la cuenta de la mesa ${estado.mesa}. Todos ven lo que se va pidiendo.` : `Con tu nombre sabemos qué pidió cada quien en la mesa ${estado.mesa}.`}
        </p>
        <Campo id="nombre-comensal" etiqueta="Nombre" falla={falla}>
          <input {...atributos("nombre-comensal", falla)} name="nombre" autoComplete="given-name" autoCapitalize="words" enterKeyHint="go" maxLength={40} />
        </Campo>
        {!falla && <Falla>{error?.mensaje}</Falla>}
        <Boton type="submit" disabled={mesa.ocupado} className="w-full">{mesa.ocupado ? "Entrando" : "Entrar a la cuenta"}</Boton>
        <p className="text-suave">Al entrar aceptas el <a href="/aviso-de-privacidad" target="_blank" className="underline underline-offset-4">aviso de privacidad</a>.</p>
      </form>
    </Hoja>
  );
}

export function HojaReservacion({ abierta, onCerrar, codigo, mesa, onLista }: ConMesa & { onLista: () => void }) {
  const [error, setError] = useState<Fallo>();
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setError(undefined);
    const r = await mesa.ejecutar(() => usarReservacion(codigo, { folio: String(f.get("folio")), telefono: String(f.get("telefono")) }));
    if (r.ok) return onLista();
    setError(r);
    if (r.campos) document.getElementById(r.campos.folio ? "folio" : "ultimos")?.focus();
  }
  return (
    <Hoja abierta={abierta} titulo="Usar mi reservación" onCerrar={onCerrar}>
      <form onSubmit={enviar} noValidate className="grid gap-5">
        <p className="text-suave">Si pagaste un anticipo, se descuenta de la cuenta. Sirve solo el día reservado y una vez.</p>
        <Campo id="folio" etiqueta="Número de reservación" falla={error?.campos?.folio}>
          <input {...atributos("folio", error?.campos?.folio)} name="folio" inputMode="numeric" autoComplete="off" maxLength={12} />
        </Campo>
        <Campo id="ultimos" etiqueta="Últimos 4 dígitos del teléfono con el que reservaste" falla={error?.campos?.telefono}>
          <input {...atributos("ultimos", error?.campos?.telefono)} name="telefono" inputMode="numeric" autoComplete="off" maxLength={4} />
        </Campo>
        {!error?.campos && <Falla>{error?.mensaje}</Falla>}
        <Boton type="submit" disabled={mesa.ocupado} className="w-full">{mesa.ocupado ? "Buscando" : "Usar reservación"}</Boton>
      </form>
    </Hoja>
  );
}

export function HojaAyuda({ abierta, onCerrar, codigo, mesa }: ConMesa) {
  const [error, setError] = useState<Fallo>();
  async function pedir(motivo: Motivo) {
    setError(undefined);
    const r = await mesa.ejecutar(() => pedirAyuda(codigo, motivo));
    if (!r.ok) setError(r);
  }
  return (
    <Hoja abierta={abierta} titulo="¿En qué te ayudamos?" onCerrar={onCerrar}>
      <ul className="grid gap-2.5">
        {(Object.keys(MOTIVOS) as Motivo[]).map((m) => {
          const aviso = mesa.estado.avisos.find((a) => a.motivo === m);
          return (
            <li key={m}>
              <button type="button" disabled={!!aviso || mesa.ocupado} onClick={() => pedir(m)} className={`min-h-16 w-full rounded-xl px-5 py-3 text-left text-lg leading-snug font-semibold transition-colors duration-150 ${aviso ? "bg-oscuro text-white" : "bg-niebla hover:bg-oscuro/12"}`}>
                {MOTIVOS[m]}
                {aviso && <span className="block text-base font-normal">{aviso.estado === "en_camino" ? "Tu mesero ya va en camino" : "Avisamos a tu mesero"}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-4"><Falla>{error?.mensaje}</Falla></div>
    </Hoja>
  );
}

/** Foto grande y descripción completa: en la lista solo caben dos renglones. */
export function HojaPlatillo({ abierta, onCerrar, producto: p, cantidad, puedePedir, onAgregar, onCambio }: Comun & { producto: Producto; cantidad: number; puedePedir: boolean; onAgregar: () => void; onCambio: (delta: number) => void }) {
  return (
    <Hoja
      abierta={abierta}
      titulo={p.nombre}
      onCerrar={onCerrar}
      pie={puedePedir && p.disponible && (cantidad ? (
        <div className="flex gap-3">
          <Cantidad valor={cantidad} nombre={p.nombre} maximo={50} onCambio={onCambio} className="h-13 flex-1 bg-niebla" />
          <Boton onClick={onCerrar} className="flex-1">Listo</Boton>
        </div>
      ) : <Boton onClick={onAgregar} className="w-full">Agregar a mi pedido</Boton>)}
    >
      {p.imagen_url && (
        <div className="relative aspect-4/3 overflow-hidden rounded-2xl bg-niebla">
          <Image src={p.imagen_url} alt={p.imagen_alt || p.nombre} fill sizes="(min-width: 600px) 520px, 100vw" quality={70} className={`object-cover ${p.disponible ? "" : "opacity-45 grayscale"}`} />
        </div>
      )}
      <p className="mt-5 text-xl font-bold tabular-nums">
        {p.disponible ? pesos(p.precio) : "Agotado"}
        {p.disponible && p.precio < p.precio_regular && <s className="ml-2.5 font-normal text-suave"><span className="sr-only">antes </span>{pesos(p.precio_regular)}</s>}
      </p>
      {p.descripcion && <p className="mt-2 text-lg">{p.descripcion}</p>}
    </Hoja>
  );
}

export function HojaComanda({ abierta, onCerrar, codigo, mesa, onEnviada }: ConMesa & { onEnviada: () => void }) {
  const [error, setError] = useState<Fallo>();
  const { lineas, piezas, subtotal, ocupado } = mesa;
  const agotados = lineas.some((l) => !l.disponible);
  const varios = mesa.estado.fase === "abierta" && mesa.estado.comensales.length > 1;

  async function enviar() {
    setError(undefined);
    const r = await mesa.ejecutar(() => enviarComanda(codigo, { clave: mesa.clave, total: subtotal, partidas: lineas.map(({ id, cantidad, notas, compartida }) => ({ id, cantidad, notas, compartida })) }));
    if (!r.ok) return setError(r);
    mesa.vaciar();
    onEnviada();
  }
  return (
    <Hoja
      abierta={abierta}
      titulo="Tu pedido"
      onCerrar={onCerrar}
      pie={lineas.length > 0 && (
        <div className="grid gap-3">
          <p className="flex items-baseline justify-between text-[1.375rem] font-bold" data-total>
            <span>Total <span className="text-base font-normal text-suave">{piezas === 1 ? "1 platillo" : `${piezas} platillos`}</span></span>
            <span className="tabular-nums">{pesos(subtotal)}</span>
          </p>
          <Falla>{error?.mensaje}</Falla>
          <Boton onClick={enviar} disabled={ocupado || agotados} className="w-full">{ocupado ? "Enviando" : "Enviar a cocina"}</Boton>
        </div>
      )}
    >
      {lineas.length === 0 && <p className="pb-4 text-lg">Todavía no eliges nada.</p>}
      <ul className="grid gap-7 pb-2">
        {lineas.map((l) => (
          <li key={l.id} data-renglon={l.nombre} className="flex gap-4">
            <div className={`relative size-20 shrink-0 overflow-hidden rounded-xl bg-niebla ${l.disponible ? "" : "opacity-50 grayscale"}`}>
              {l.imagen_url && <Image src={l.imagen_url} alt="" fill sizes="80px" quality={55} className="object-cover" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="flex justify-between gap-3 text-lg leading-tight font-bold">
                <span className="min-w-0">{l.nombre}</span>
                <span className="tabular-nums">{l.disponible ? pesos(l.importe) : "Se agotó"}</span>
              </p>
              {l.disponible ? (
                <>
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1">
                    <Cantidad valor={l.cantidad} nombre={l.nombre} maximo={50} onCambio={(d) => mesa.cambiarCantidad(l.id, d)} className="w-29 bg-niebla" />
                    {(varios || l.compartida) && (
                      <label className="flex min-h-11 items-center gap-2.5">
                        <input type="checkbox" checked={l.compartida} onChange={(e) => mesa.editarLinea(l.id, { compartida: e.target.checked })} className="size-6 accent-oscuro" />
                        Para compartir
                      </label>
                    )}
                  </div>
                  <details open={!!l.notas || undefined}>
                    <summary className="w-fit leading-11 text-suave underline underline-offset-5">Nota para la cocina</summary>
                    <input className="campo" aria-label={`Nota para ${l.nombre}`} placeholder="Sin cebolla" maxLength={200} defaultValue={l.notas} onChange={(e) => mesa.editarLinea(l.id, { notas: e.target.value })} />
                  </details>
                </>
              ) : (
                <button type="button" onClick={() => mesa.cambiarCantidad(l.id, -l.cantidad)} className="mt-2.5 h-11 rounded-lg bg-niebla px-5 font-semibold">Quitar</button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {lineas.some((l) => l.compartida) && <p className="pt-3 text-suave">Lo que es para compartir se reparte entre todos los de la mesa.</p>}
    </Hoja>
  );
}

export function HojaPagar({ abierta, onCerrar, onAvisado, codigo, mesa, cuenta: c }: ConMesa & { cuenta: EstadoUnido; onAvisado: () => void }) {
  const [elegido, setAlcance] = useState<Alcance>("todo");
  const [forma, setForma] = useState<FormaPago>();
  const [elegidas, setElegidas] = useState<number>();
  const [error, setError] = useState<Fallo>();
  const pagaCon = useRef<HTMLInputElement>(null);

  // Con una sola persona las tres opciones serían la misma.
  const solo = c.comensales.length < 2;
  const alcance = solo ? "todo" : elegido;
  const partes = elegidas ?? Math.max(2, c.comensales.length);
  const apartado = c.cobros.reduce((t, x) => t + Math.round(x.importe * 100), 0) / 100;
  const libre = Math.max(0, Math.round((c.saldo - apartado) * 100) / 100);
  const opciones: { valor: Alcance; texto: string; importe: number }[] = [
    { valor: "todo", texto: libre < c.total - c.anticipo ? "Todo lo que falta" : "Toda la cuenta", importe: libre },
    { valor: "mio", texto: "Solo lo mío", importe: Math.min(libre, c.mio) },
    { valor: "iguales", texto: "Partes iguales", importe: Math.min(libre, parteIgual(c.repartir ?? c.total - c.anticipo, partes)) },
  ];
  const importe = opciones.find((o) => o.valor === alcance)!.importe;

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!forma) return setError({ ok: false, codigo: "", mensaje: "", campos: { forma: "Elige efectivo o tarjeta." } });
    const texto = (forma === "efectivo" && pagaCon.current?.value.replace(/[$,\s]/g, "")) || "";
    setError(undefined);
    const r = await mesa.ejecutar(() => pedirCuenta(codigo, { forma, alcance, partes: alcance === "iguales" ? partes : null, pagaCon: texto ? Number(texto) : null }));
    if (r.ok) return onAvisado();
    setError(r);
    if (r.campos?.pagaCon) pagaCon.current?.focus();
  }
  const opcion = "flex min-h-16 items-center justify-between gap-4 rounded-xl bg-niebla px-5 py-2.5 text-lg font-semibold transition-colors duration-150 has-checked:bg-oscuro has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-oscuro has-disabled:opacity-50";
  return (
    <Hoja abierta={abierta} titulo="Quiero pagar" onCerrar={onCerrar}>
      <form onSubmit={enviar} noValidate className="grid gap-7">
        {solo ? (
          <p className="flex items-baseline justify-between gap-4 text-xl font-bold"><span>{opciones[0]!.texto}</span><span className="tabular-nums">{pesos(libre)}</span></p>
        ) : <fieldset className="grid min-w-0 gap-2.5">
          <legend className="mb-2 font-semibold">¿Qué vas a pagar?</legend>
          {opciones.map((o) => (
            <label key={o.valor} className={opcion}>
              <input type="radio" name="alcance" checked={alcance === o.valor} disabled={o.importe <= 0} onChange={() => { setAlcance(o.valor); setError(undefined); }} className="sr-only" />
              {o.texto}
              <span className="tabular-nums">{pesos(o.importe)}</span>
            </label>
          ))}
          {alcance === "iguales" && (
            <div className="flex items-center justify-between gap-4 pl-5">
              <span>¿Entre cuántas personas?</span>
              <div className="flex items-center rounded-lg bg-niebla font-bold">
                <button type="button" aria-label="Una persona menos" disabled={partes <= 2} onClick={() => setElegidas(partes - 1)} className="size-11 text-xl disabled:opacity-40">−</button>
                <span aria-live="polite" className="min-w-7 text-center tabular-nums">{partes}</span>
                <button type="button" aria-label="Una persona más" disabled={partes >= 30} onClick={() => setElegidas(partes + 1)} className="size-11 text-xl disabled:opacity-40">+</button>
              </div>
            </div>
          )}
        </fieldset>}
        <fieldset className="min-w-0">
          <legend className="mb-2 font-semibold">¿Con qué?</legend>
          <div className="grid grid-cols-2 gap-2.5">
            {(["efectivo", "tarjeta"] as const).map((f) => (
              <label key={f} className={`${opcion} justify-center`}>
                <input type="radio" name="forma" checked={forma === f} onChange={() => { setForma(f); setError(undefined); }} className="sr-only" />
                {f === "efectivo" ? "Efectivo" : "Tarjeta"}
              </label>
            ))}
          </div>
          {error?.campos?.forma && <p role="alert" className="mt-2 font-semibold text-error">{error.campos.forma}</p>}
        </fieldset>
        {forma === "efectivo" && (
          <Campo id="paga-con" etiqueta="¿Con cuánto pagas? (opcional)" falla={error?.campos?.pagaCon}>
            <input ref={pagaCon} {...atributos("paga-con", error?.campos?.pagaCon)} inputMode="decimal" onChange={() => error && setError(undefined)} autoComplete="off" placeholder="Para llevarte cambio" maxLength={10} />
          </Campo>
        )}
        {!error?.campos && <Falla>{error?.mensaje}</Falla>}
        <div className="grid gap-3">
          <Boton type="submit" disabled={mesa.ocupado || importe <= 0} className="w-full">{mesa.ocupado ? "Avisando" : "Avisar a mi mesero"}</Boton>
          <p className="text-center text-suave">Aquí no se cobra nada. Pagas en la mesa.</p>
        </div>
      </form>
    </Hoja>
  );
}

const union = new Intl.ListFormat("es-MX", { type: "conjunction" });
export const lista = (nombres: string[]) => union.format(nombres);
export const estaUnido = (e: EstadoMesa): e is EstadoUnido => e.fase === "abierta" && !!e.yo;
