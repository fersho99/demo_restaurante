"use client";

import { type FormEvent, useRef, useState } from "react";
import { aNumero, pesos, sumar } from "@/lib/formato";
import type { FormaPago } from "@/modulos/mesa/datos";
import { nuevaClave } from "@/modulos/pedido/carrito";
import { Boton } from "@/ui/boton";
import { atributos, Campo, Falla, Hoja } from "@/ui/hoja";
import { Diferencia } from "./caja";
import type { CobroCaja, CuentaCaja, PedidoCaja, Turno } from "./datos";
import type { Mostrador } from "./pantalla";
import { OPCION } from "./piezas";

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
    <Hoja abierta={abierta} titulo={p ? `Cobrar el pedido ${p.folio}` : `Cobrar la mesa ${c.mesa}`} onCerrar={onCerrar}>
      <form onSubmit={enviar} noValidate className="grid gap-6">
        {p ? <p className="flex items-baseline justify-between gap-4 text-xl font-bold"><span className="min-w-0 break-words">{p.nombre}</span><span className="tabular-nums">{pesos(p.total)}</span></p> : (
          <fieldset className="grid min-w-0 gap-2">
            <legend className="mb-2 font-semibold">¿Qué te pagan?</legend>
            {[...c.piden.map((s) => ({ id: String(s.id), nombre: `Lo de ${s.quien ?? "la mesa"}`, debe: s.importe as number | null })), { id: "todo", nombre: c.cobrado || c.anticipo ? "Todo lo que falta" : "Toda la cuenta", debe: c.saldo }, { id: "otra", nombre: "Otra cantidad", debe: null }].map((o) => (
              <label key={o.id} className={OPCION}>
                <input type="radio" name="que-caja" checked={que === o.id} onChange={() => { setQue(o.id); tocar(); const s = c.piden.find((x) => String(x.id) === o.id); if (s) setForma(s.forma); }} className="sr-only" />
                <span className="min-w-0 break-words">{o.nombre}</span>
                {o.debe !== null && <span className="tabular-nums">{pesos(o.debe)}</span>}
              </label>
            ))}
            {que === "otra" && <input className="campo" aria-label="Cantidad a cobrar" {...DINERO} placeholder={`Hasta ${pesos(c.saldo)}`} value={otra} onChange={(e) => { setOtra(e.target.value); tocar(); }} />}
          </fieldset>
        )}
        <fieldset className="min-w-0">
          <legend className="mb-2 font-semibold">¿Con qué?</legend>
          <div className="grid grid-cols-2 gap-2.5">
            {(["efectivo", "tarjeta"] as const).map((f) => (
              <label key={f} className={`${OPCION} justify-center`}>
                <input type="radio" name="forma-caja" checked={forma === f} onChange={() => { setForma(f); tocar(); }} className="sr-only" />
                {f === "efectivo" ? "Efectivo" : "Tarjeta"}
              </label>
            ))}
          </div>
        </fieldset>
        {forma === "efectivo" && (
          <div>
            <Campo id="caja-recibe" etiqueta="¿Cuánto te dan? (opcional)"><input {...atributos("caja-recibe")} {...DINERO} value={recibe} onChange={(e) => { setRecibe(e.target.value); setError(""); }} /></Campo>
            {cambio !== null && cambio >= 0 && importe > 0 && <p role="status" className="mt-3 text-xl font-bold">Cambio: {pesos(cambio)}</p>}
          </div>
        )}
        <Falla>{error}</Falla>
        <div className="grid gap-3">
          <Boton type="submit" disabled={mostrador.ocupado} className="w-full">{mostrador.ocupado ? "Registrando" : `Ya cobré ${pesos(importe)}`}</Boton>
          <p className="text-center text-suave">Regístralo cuando ya tengas el dinero o la terminal lo apruebe.</p>
        </div>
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
    <Hoja abierta={abierta} titulo="Abrir caja" onCerrar={onCerrar}>
      <form onSubmit={enviar} noValidate className="grid gap-6">
        <Campo id="fondo" etiqueta="¿Cuánto efectivo hay en el cajón?" falla={error}><input {...atributos("fondo", error)} {...DINERO} value={fondo} onChange={(e) => { setFondo(e.target.value); setError(""); }} /></Campo>
        <Boton type="submit" disabled={mostrador.ocupado} className="w-full">Abrir caja</Boton>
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
  const diferencia = sumar([centavos(efectivo), centavos(tarjeta), -t.fondo, -t.efectivo, -t.tarjeta]);
  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!completo) return setError("Escribe las dos cantidades. Si no hubo, pon 0.");
    const r = await mostrador.hacer("caja_corte", { p_turno: t.id, p_efectivo: centavos(efectivo), p_tarjeta: centavos(tarjeta), p_nota: nota });
    if (!r.ok) return setError(r.mensaje);
    onCerrar();
    mostrador.avisar({ texto: "Corte guardado. La caja quedó cerrada." });
  }
  return (
    <Hoja abierta={abierta} titulo="Hacer corte" onCerrar={onCerrar}>
      <form onSubmit={enviar} noValidate className="grid gap-6">
        <p className="text-lg">Cuenta el cajón y revisa la terminal. Después compara con lo registrado.</p>
        <Campo id="corte-efectivo" etiqueta="Efectivo en el cajón"><input {...atributos("corte-efectivo")} {...DINERO} value={efectivo} onChange={(e) => { setEfectivo(e.target.value); setError(""); }} /></Campo>
        <Campo id="corte-tarjeta" etiqueta="Total en la terminal"><input {...atributos("corte-tarjeta")} {...DINERO} value={tarjeta} onChange={(e) => { setTarjeta(e.target.value); setError(""); }} /></Campo>
        {completo && (
          <div role="status" className="rounded-xl bg-niebla p-5 text-lg">
            <p>Debe haber {pesos(sumar([t.fondo, t.efectivo]))} en efectivo y {pesos(t.tarjeta)} en la terminal.</p>
            <Diferencia monto={diferencia} />
          </div>
        )}
        <Campo id="corte-nota" etiqueta="Nota (opcional)"><input {...atributos("corte-nota")} maxLength={300} value={nota} onChange={(e) => setNota(e.target.value)} /></Campo>
        <Falla>{error}</Falla>
        <div className="grid gap-3">
          <Boton type="submit" disabled={mostrador.ocupado} className="w-full">Guardar el corte</Boton>
          <p className="text-suave">Es un control interno, no una factura. El corte no se puede cambiar después.</p>
        </div>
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
    <Hoja abierta={abierta} titulo="Anular cobro" onCerrar={onCerrar}>
      <div className="grid gap-5">
        <p className="text-lg">Se quita el cobro de {pesos(c.importe)} de {c.mesa ? `la mesa ${c.mesa}` : `el pedido ${c.pedido}`} y vuelve a quedar por cobrar. El dueño lo ve en su panel.</p>
        <Falla>{error}</Falla>
        <Boton disabled={mostrador.ocupado} onClick={() => void anular()} className="w-full">Anular el cobro</Boton>
      </div>
    </Hoja>
  );
}
