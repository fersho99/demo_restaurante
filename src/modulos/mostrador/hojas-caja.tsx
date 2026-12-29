"use client";

import { type FormEvent, useRef, useState } from "react";
import { aNumero, pesos, sumar } from "@/lib/formato";
import type { FormaPago } from "@/modulos/mesa/datos";
import { nuevaClave } from "@/modulos/pedido/carrito";
import { Boton, OPCION } from "@/ui/boton";
import { atributos, Campo, Falla, Hoja } from "@/ui/hoja";
import { cuadre } from "./caja";
import { type CobroCaja, type CuentaCaja, enCajon, type Gasto, type PedidoCaja, type Turno } from "./datos";
import type { Mostrador } from "./pantalla";

type Comun = { abierta: boolean; onCerrar: () => void; mostrador: Mostrador };

const centavos = (t: string) => Math.round(aNumero(t) * 100) / 100;
const esCantidad = (t: string) => /^[$\s]*\d[\d,]*(\.\d{0,2})?\s*$/.test(t);
const DINERO = { inputMode: "decimal", autoComplete: "off", maxLength: 12 } as const;

/** De una mesa se puede cobrar por partes; un pedido para llevar se cobra completo. */
export function HojaCobro({ abierta, onCerrar, mostrador, cuenta: c, pedido: p }: Comun & ({ cuenta: CuentaCaja; pedido?: undefined } | { cuenta?: undefined; pedido: PedidoCaja })) {
  const [que, setQue] = useState(c?.piden[0] ? String(c.piden[0].id) : "todo");
  const [otra, setOtra] = useState("");
  const [forma, setForma] = useState<FormaPago | null>(c?.piden[0]?.forma ?? null);
  const [recibe, setRecibe] = useState(c?.piden[0]?.paga_con ? String(c.piden[0].paga_con) : "");
  const [error, setError] = useState("");
  const clave = useRef("");
  const pide = c?.piden.find((s) => String(s.id) === que);
  const importe = p ? p.total : pide ? pide.importe : que === "todo" ? c.saldo : que === "otra" ? centavos(otra) : 0;
  const cambio = aNumero(recibe) ? sumar([aNumero(recibe), -importe]) : null;
  // Otro importe o forma es otro cobro; reintentar el mismo no lo duplica.
  const tocar = () => { clave.current = ""; setError(""); };

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (importe <= 0) return setError(que === "otra" ? "Escribe cuánto vas a cobrar." : "Ese cobro ya se registró o el cliente lo canceló. Elige qué cobrar.");
    if (!forma) return setError("Elige efectivo o tarjeta.");
    if (forma === "efectivo" && cambio !== null && cambio < 0) return setError(`Faltan ${pesos(-cambio)}.`);
    clave.current ||= nuevaClave();
    const r = p
      ? await mostrador.hacer("caja_cobrar_pedido", { p_pedido: p.id, p_forma: forma, p_clave: clave.current, p_total: p.total })
      : await mostrador.hacer("caja_cobrar_cuenta", { datos: { clave: clave.current, cuenta_id: c.id, importe, forma_pago: forma, solicitud_id: pide?.id ?? null, comensal_id: null } });
    if (!r.ok) return setError(r.mensaje);
    onCerrar();
    mostrador.avisar({ texto: `Cobraste ${pesos(importe)}, ${p ? `pedido ${p.folio}` : `mesa ${c.mesa}`}.${forma === "efectivo" && cambio ? ` Da ${pesos(cambio)} de cambio.` : ""}` });
  }
  return (
    <Hoja abierta={abierta} titulo={p ? `Cobrar el pedido ${p.folio}` : `Cobrar la mesa ${c.mesa}`} onCerrar={onCerrar}
      pie={(
        <>
          <Falla>{error}</Falla>
          <p className="text-suave">Regístralo cuando ya tengas el dinero o la terminal lo apruebe.</p>
          <Boton barra type="submit" form="f-cobro" disabled={mostrador.ocupado}>{mostrador.ocupado ? "Registrando" : <><span>Ya cobré</span><span className="tabular-nums">{pesos(importe)}</span></>}</Boton>
        </>
      )}
    >
      <form id="f-cobro" onSubmit={enviar} noValidate className="grid gap-6">
        {p ? <p className="flex items-baseline justify-between gap-4 text-[1.875rem] leading-tight font-bold"><span className="min-w-0 break-words">{p.nombre}</span><span className="tabular-nums">{pesos(p.total)}</span></p> : (
          <fieldset className="grid min-w-0">
            <legend className="mb-2 font-bold">¿Qué te pagan?</legend>
            {[...c.piden.map((s) => ({ id: String(s.id), nombre: `Lo de ${s.quien ?? "la mesa"}`, debe: s.importe as number | null })), { id: "todo", nombre: c.cobrado || c.anticipo ? "Todo lo que falta" : "Toda la cuenta", debe: c.saldo }, { id: "otra", nombre: "Otra cantidad", debe: null }].map((o) => (
              <label key={o.id} className={`${OPCION} justify-between font-semibold`}>
                <input type="radio" name="que-caja" checked={que === o.id} onChange={() => { setQue(o.id); tocar(); const s = c.piden.find((x) => String(x.id) === o.id); if (s) setForma(s.forma); }} className="sr-only" />
                <span className="min-w-0 break-words">{o.nombre}</span>
                {o.debe !== null && <span className="tabular-nums">{pesos(o.debe)}</span>}
              </label>
            ))}
            {que === "otra" && <input className="campo mt-3" aria-label="Cantidad a cobrar" {...DINERO} placeholder={`Hasta ${pesos(c.saldo)}`} value={otra} onChange={(e) => { setOtra(e.target.value); tocar(); }} />}
          </fieldset>
        )}
        <fieldset className="min-w-0">
          <legend className="mb-2 font-bold">¿Con qué?</legend>
          <div className="grid grid-cols-2">
            {(["efectivo", "tarjeta"] as const).map((f) => (
              <label key={f} className={`${OPCION} justify-center font-semibold`}>
                <input type="radio" name="forma-caja" checked={forma === f} onChange={() => { setForma(f); tocar(); }} className="sr-only" />
                {f === "efectivo" ? "Efectivo" : "Tarjeta"}
              </label>
            ))}
          </div>
        </fieldset>
        {forma === "efectivo" && (
          <div>
            <Campo id="caja-recibe" etiqueta="¿Cuánto te dan? (opcional)"><input {...atributos("caja-recibe")} {...DINERO} value={recibe} onChange={(e) => { setRecibe(e.target.value); setError(""); }} /></Campo>
            {cambio !== null && cambio >= 0 && importe > 0 && <p role="status" className="mt-3 text-[1.875rem] leading-tight font-bold">Cambio: {pesos(cambio)}</p>}
          </div>
        )}
      </form>
    </Hoja>
  );
}

export function HojaAbrir({ abierta, onCerrar, mostrador }: Comun) {
  const [fondo, setFondo] = useState("");
  const [error, setError] = useState("");
  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!esCantidad(fondo)) return setError("Escribe cuánto hay. Si está vacío, pon 0.");
    const r = await mostrador.hacer("caja_abrir", { p_fondo: centavos(fondo) });
    if (!r.ok) return setError(r.mensaje);
    onCerrar();
  }
  return (
    <Hoja abierta={abierta} titulo="Abrir caja" onCerrar={onCerrar} pie={<Boton barra type="submit" form="f-abrir" disabled={mostrador.ocupado}>Abrir caja</Boton>}>
      <form id="f-abrir" onSubmit={enviar} noValidate className="grid gap-6">
        <Campo id="fondo" etiqueta="¿Cuánto efectivo hay en el cajón?" falla={error}><input {...atributos("fondo", error)} {...DINERO} value={fondo} onChange={(e) => { setFondo(e.target.value); setError(""); }} /></Campo>
      </form>
    </Hoja>
  );
}

export function HojaCorte({ abierta, onCerrar, mostrador, turno: t }: Comun & { turno: Turno }) {
  const [efectivo, setEfectivo] = useState("");
  const [tarjeta, setTarjeta] = useState("");
  const [nota, setNota] = useState("");
  const [error, setError] = useState("");
  const completo = esCantidad(efectivo) && esCantidad(tarjeta);
  const diferencia = sumar([centavos(efectivo), centavos(tarjeta), -enCajon(t), -t.tarjeta]);
  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!completo) return setError("Escribe las dos cantidades. Si no hubo, pon 0.");
    const r = await mostrador.hacer("caja_corte", { p_turno: t.id, p_efectivo: centavos(efectivo), p_tarjeta: centavos(tarjeta), p_nota: nota });
    if (!r.ok) return setError(r.mensaje);
    onCerrar();
    mostrador.avisar({ texto: "Corte guardado. La caja quedó cerrada." });
  }
  return (
    <Hoja abierta={abierta} titulo="Hacer corte" onCerrar={onCerrar}
      pie={(
        <>
          <Falla>{error}</Falla>
          <p className="text-suave">Es un control interno, no una factura. El corte no se puede cambiar después.</p>
          <Boton barra type="submit" form="f-corte" disabled={mostrador.ocupado}>Guardar el corte</Boton>
        </>
      )}
    >
      <form id="f-corte" onSubmit={enviar} noValidate className="grid gap-6">
        <p className="text-lg">Cuenta el cajón y revisa la terminal. Después compara con lo registrado.</p>
        <Campo id="corte-efectivo" etiqueta="Efectivo en el cajón"><input {...atributos("corte-efectivo")} {...DINERO} value={efectivo} onChange={(e) => { setEfectivo(e.target.value); setError(""); }} /></Campo>
        <Campo id="corte-tarjeta" etiqueta="Total en la terminal"><input {...atributos("corte-tarjeta")} {...DINERO} value={tarjeta} onChange={(e) => { setTarjeta(e.target.value); setError(""); }} /></Campo>
        {completo && (
          <div role="status" className="grid gap-1.5 text-lg">
            <p className={`text-[2.375rem] leading-[1.05] font-bold tracking-[-.02em] ${diferencia < 0 ? "text-error" : ""}`}>{cuadre(diferencia)}</p>
            <p>Debe haber {pesos(enCajon(t))} en efectivo y {pesos(t.tarjeta)} en la terminal.{!!t.gastado && ` Ya se restaron ${pesos(t.gastado)} de gastos.`}</p>
          </div>
        )}
        <Campo id="corte-nota" etiqueta="Nota (opcional)"><input {...atributos("corte-nota")} maxLength={300} value={nota} onChange={(e) => setNota(e.target.value)} /></Campo>
      </form>
    </Hoja>
  );
}

export function HojaAnular({ abierta, onCerrar, mostrador, cobro: c }: Comun & { cobro: CobroCaja }) {
  const [error, setError] = useState("");
  async function anular() {
    const r = await mostrador.hacer("anular_cobro", { p_cobro: c.id });
    if (!r.ok) return setError(r.mensaje);
    onCerrar();
    mostrador.avisar({ texto: `Cobro de ${pesos(c.importe)} anulado.` });
  }
  return (
    <Hoja abierta={abierta} titulo="Anular cobro" onCerrar={onCerrar} pie={<><Falla>{error}</Falla><Boton barra disabled={mostrador.ocupado} onClick={() => void anular()}>Anular el cobro</Boton></>}>
      <p className="text-lg">Se quita el cobro de {pesos(c.importe)} de {c.mesa ? `la mesa ${c.mesa}` : `el pedido ${c.pedido}`} y vuelve a quedar por cobrar. El dueño lo ve en su panel.</p>
    </Hoja>
  );
}

/** Solo lo que sale del cajón en efectivo: gas, hielo, propinas. */
export function HojaGasto({ abierta, onCerrar, mostrador, turno: t }: Comun & { turno: Turno }) {
  const [importe, setImporte] = useState("");
  const [motivo, setMotivo] = useState("");
  const [fallas, setFallas] = useState<{ importe?: string; motivo?: string }>({});
  const [error, setError] = useState("");
  const clave = useRef("");
  const sale = esCantidad(importe) ? centavos(importe) : 0;
  const queda = sumar([enCajon(t), -sale]);
  const tocar = () => { clave.current = ""; setError(""); setFallas({}); };

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const f = { importe: sale <= 0 ? "Escribe cuánto salió." : queda < 0 ? `En el cajón solo debe haber ${pesos(enCajon(t))}.` : undefined, motivo: motivo.trim().length < 2 ? "Escribe en qué se gastó." : undefined };
    setFallas(f);
    if (f.importe || f.motivo) return;
    clave.current ||= nuevaClave();
    const r = await mostrador.hacer("caja_gasto", { datos: { clave: clave.current, importe: sale, motivo } });
    if (!r.ok) return setError(r.mensaje);
    onCerrar();
    mostrador.avisar({ texto: `Gasto registrado. En el cajón deben quedar ${pesos(queda)}.` });
  }
  return (
    <Hoja
      abierta={abierta} titulo="Registrar gasto" onCerrar={onCerrar}
      pie={<><Falla>{error}</Falla><p className="text-suave">Queda con tu nombre y el dueño lo ve en su panel.</p><Boton barra type="submit" form="f-gasto" disabled={mostrador.ocupado}>{mostrador.ocupado ? "Guardando" : "Guardar gasto"}</Boton></>}
    >
      <form id="f-gasto" onSubmit={enviar} noValidate className="grid gap-6">
        <Campo id="gasto-importe" etiqueta="¿Cuánto salió del cajón?" falla={fallas.importe}><input {...atributos("gasto-importe", fallas.importe)} {...DINERO} value={importe} onChange={(e) => { setImporte(e.target.value); tocar(); }} /></Campo>
        <Campo id="gasto-motivo" etiqueta="¿En qué se gastó?" falla={fallas.motivo}><input {...atributos("gasto-motivo", fallas.motivo)} autoComplete="off" maxLength={80} placeholder="Gas" value={motivo} onChange={(e) => { setMotivo(e.target.value); tocar(); }} /></Campo>
        {sale > 0 && queda >= 0 && <p role="status" className="text-lg">En el cajón deben quedar <b>{pesos(queda)}</b>.</p>}
      </form>
    </Hoja>
  );
}

export function HojaAnularGasto({ abierta, onCerrar, mostrador, gasto: g }: Comun & { gasto: Gasto }) {
  const [error, setError] = useState("");
  async function anular() {
    const r = await mostrador.hacer("caja_anular_gasto", { p_gasto: g.id });
    if (!r.ok) return setError(r.mensaje);
    onCerrar();
    mostrador.avisar({ texto: `Gasto de ${pesos(g.importe)} anulado.` });
  }
  return (
    <Hoja abierta={abierta} titulo="Anular gasto" onCerrar={onCerrar} pie={<><Falla>{error}</Falla><Boton barra disabled={mostrador.ocupado} onClick={() => void anular()}>Anular el gasto</Boton></>}>
      <p className="text-lg">Los {pesos(g.importe)} de {g.motivo} vuelven a contar en el cajón. El gasto se queda en la lista como anulado, con tu nombre.</p>
    </Hoja>
  );
}
