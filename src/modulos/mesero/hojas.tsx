"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { importe as multiplicar, pesos, sumar } from "@/lib/formato";
import type { EstadoPlatillo, Platillo } from "@/modulos/menu/tipos";
import type { FormaPago } from "@/modulos/mesa/datos";
import { nuevaClave } from "@/modulos/pedido/carrito";
import { cambiarSonido, useSonido } from "@/modulos/personal/sonido";
import { Boton } from "@/ui/boton";
import { Cantidad, Signo } from "@/ui/cantidad";
import { atributos, Campo, Falla, Hoja } from "@/ui/hoja";
import type { Aviso, CobroHecho, CuentaMesa, EstadoMesero, MesaMesero } from "./datos";
import type { Mesero } from "./usar-mesero";

export type ProductoMesero = Pick<Platillo, "id" | "nombre" | "disponible" | "precio" | "categoria_nombre">;
type Comun = { abierta: boolean; onCerrar: () => void };
type DeMesa = Comun & { mesa: number; mesero: Mesero; cuenta: CuentaMesa };

const OPCION = "flex min-h-14 items-center justify-between gap-4 rounded-xl bg-niebla px-5 py-2 text-lg font-semibold transition-colors duration-150 has-checked:bg-oscuro has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-oscuro has-disabled:opacity-50";
const aNumero = (t: string) => Number(t.replace(/[$,\s]/g, "")) || 0;

/** Desde un aviso ya viene qué y con qué; si no, el mesero lo elige. */
export function HojaCobrar({ abierta, onCerrar, mesa, mesero, cuenta: c, aviso, onCobrado }: DeMesa & { aviso?: Aviso; onCobrado: () => void }) {
  // Si el cliente cancela o alguien más cobra, no debe pasar solo a "toda la cuenta".
  const [desdeAviso] = useState(!!aviso);
  const [que, setQue] = useState("todo");
  const [otra, setOtra] = useState("");
  const [forma, setForma] = useState<FormaPago | null>(aviso?.forma ?? null);
  const [recibe, setRecibe] = useState(aviso?.paga_con ? String(aviso.paga_con) : "");
  const [error, setError] = useState("");
  const clave = useRef("");
  const persona = c.comensales.find((p) => p.id === que);
  const importe = aviso ? aviso.importe! : que === "todo" ? c.saldo : que === "otra" ? Math.round(aNumero(otra) * 100) / 100 : (persona?.debe ?? 0);
  const cambio = aNumero(recibe) ? sumar([aNumero(recibe), -importe]) : null;
  // Otro importe o forma es otro cobro; reintentar el mismo no lo duplica.
  const tocar = () => { clave.current = ""; setError(""); };

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (importe <= 0) return setError("Escribe cuánto vas a cobrar.");
    if (!forma) return setError("Elige efectivo o tarjeta.");
    if (forma === "efectivo" && cambio !== null && cambio < 0) return setError(`Faltan ${pesos(-cambio)}.`);
    clave.current ||= nuevaClave();
    const r = await mesero.ejecutar("registrar_cobro", { datos: { clave: clave.current, cuenta_id: c.id, importe, forma_pago: forma, solicitud_id: aviso?.id ?? null, comensal_id: aviso ? null : (persona?.id ?? null) } });
    if (!r.ok) return setError(r.mensaje);
    clave.current = "";
    onCobrado();
  }
  if (desdeAviso && !aviso) {
    return (
      <Hoja abierta={abierta} titulo={`Cobrar la mesa ${mesa}`} onCerrar={onCerrar}>
        <div className="grid gap-5">
          <p role="status" className="text-lg">Este cobro ya se registró o el cliente lo canceló. Revisa la cuenta antes de cobrar.</p>
          <Boton onClick={onCerrar} className="w-full">Ver la cuenta</Boton>
        </div>
      </Hoja>
    );
  }
  return (
    <Hoja abierta={abierta} titulo={`Cobrar la mesa ${mesa}`} onCerrar={onCerrar}>
      <form onSubmit={enviar} noValidate className="grid gap-6">
        {aviso ? (
          <p className="flex items-baseline justify-between gap-4 text-xl font-bold"><span>{aviso.quien ?? "Total"}</span><span className="tabular-nums">{pesos(importe)}</span></p>
        ) : (
          <fieldset className="grid min-w-0 gap-2">
            <legend className="mb-2 font-semibold">¿Qué te pagan?</legend>
            {[{ id: "todo", nombre: c.cobrado || c.anticipo ? "Todo lo que falta" : "Toda la cuenta", debe: c.saldo }, ...(c.comensales.length > 1 ? c.comensales : []), { id: "otra", nombre: "Otra cantidad", debe: null }].map((o) => (
              <label key={o.id} className={OPCION}>
                <input type="radio" name="que" checked={que === o.id} disabled={o.debe !== null && o.debe <= 0} onChange={() => { setQue(o.id); tocar(); }} className="sr-only" />
                <span className="min-w-0 break-words">{o.nombre}</span>
                {o.debe !== null && <span className="tabular-nums">{pesos(o.debe)}</span>}
              </label>
            ))}
            {que === "otra" && <input className="campo" aria-label="Cantidad a cobrar" inputMode="decimal" autoComplete="off" placeholder={`Hasta ${pesos(c.saldo)}`} maxLength={10} value={otra} onChange={(e) => { setOtra(e.target.value); tocar(); }} />}
          </fieldset>
        )}
        <fieldset className="min-w-0">
          <legend className="mb-2 font-semibold">¿Con qué?</legend>
          <div className="grid grid-cols-2 gap-2.5">
            {(["efectivo", "tarjeta"] as const).map((f) => (
              <label key={f} className={`${OPCION} justify-center`}>
                <input type="radio" name="forma-cobro" checked={forma === f} onChange={() => { setForma(f); tocar(); }} className="sr-only" />
                {f === "efectivo" ? "Efectivo" : "Tarjeta"}
              </label>
            ))}
          </div>
        </fieldset>
        {forma === "efectivo" && (
          <div>
            <Campo id="recibe" etiqueta="¿Cuánto te dan? (opcional)">
              <input {...atributos("recibe")} inputMode="decimal" autoComplete="off" maxLength={10} value={recibe} onChange={(e) => { setRecibe(e.target.value); setError(""); }} />
            </Campo>
            {cambio !== null && cambio >= 0 && importe > 0 && <p role="status" className="mt-3 text-xl font-bold">Cambio: {pesos(cambio)}</p>}
          </div>
        )}
        <Falla>{error}</Falla>
        <div className="grid gap-3">
          <Boton type="submit" disabled={mesero.ocupado} className="w-full">{mesero.ocupado ? "Registrando" : `Ya cobré ${pesos(importe)}`}</Boton>
          <p className="text-center text-suave">Regístralo cuando ya tengas el dinero o la terminal lo apruebe.</p>
        </div>
      </form>
    </Hoja>
  );
}

type Elegido = { cantidad: number; notas: string };

export function HojaAgregar({ abierta, onCerrar, mesa, mesero, cuenta: c, productos }: DeMesa & { productos: ProductoMesero[] }) {
  const [elegidos, setElegidos] = useState<Record<string, Elegido>>({});
  const [para, setPara] = useState("");
  const [busca, setBusca] = useState("");
  const [error, setError] = useState("");
  const [vigentes, setVigentes] = useState<Map<string, EstadoPlatillo>>();
  const clave = useRef("");

  useEffect(() => {
    if (!abierta) return;
    let vivo = true;
    fetch("/api/menu", { cache: "no-store" }).then((r) => r.json()).then((l: EstadoPlatillo[]) => { if (vivo) setVigentes(new Map(l.map((p) => [p.id, p]))); }).catch(() => {});
    return () => { vivo = false; };
  }, [abierta, error]);

  const carta = productos.map((p) => (vigentes ? { ...p, ...(vigentes.get(p.id) ?? { disponible: false }) } : p));
  const lineas = carta.flatMap((p) => (elegidos[p.id] ? [{ ...p, ...elegidos[p.id]! }] : []));
  const total = sumar(lineas.map((l) => multiplicar(l.precio, l.cantidad)));
  const llano = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const vistos = Map.groupBy(carta.filter((p) => llano(p.nombre).includes(llano(busca.trim()))), (p) => p.categoria_nombre);

  function cambiar(id: string, cambio: Partial<Elegido>) {
    clave.current = "";
    setError("");
    setElegidos((previo) => {
      const nuevo = { ...previo, [id]: { cantidad: 0, notas: "", ...previo[id], ...cambio } };
      if (nuevo[id]!.cantidad < 1) delete nuevo[id];
      return nuevo;
    });
  }
  async function enviar() {
    clave.current ||= nuevaClave();
    const r = await mesero.ejecutar("mesero_pedir", { p_cuenta: c.id, datos: { clave_cliente: clave.current, comensal_id: para || null, total_visto: total, partidas: lineas.map((l) => ({ platillo_id: l.id, cantidad: l.cantidad, notas: l.notas })) } });
    if (!r.ok) return setError(r.mensaje);
    clave.current = "";
    setElegidos({});
    setBusca("");
    setPara("");
    onCerrar();
  }
  return (
    <Hoja
      abierta={abierta}
      titulo={`Agregar a la mesa ${mesa}`}
      onCerrar={onCerrar}
      pie={lineas.length > 0 && (
        <div className="grid gap-3">
          <Falla>{error}</Falla>
          <Boton onClick={enviar} disabled={mesero.ocupado || lineas.some((l) => !l.disponible)} className="w-full">{mesero.ocupado ? "Enviando" : `Enviar a cocina, ${pesos(total)}`}</Boton>
        </div>
      )}
    >
      <div className="grid gap-5">
        {c.comensales.length > 0 && (
          <Campo id="para-quien" etiqueta="¿Para quién?">
            <select id="para-quien" className="campo" value={para} onChange={(e) => { setPara(e.target.value); clave.current = ""; }}>
              <option value="">Para toda la mesa</option>
              {c.comensales.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </Campo>
        )}
        <Campo id="busca-platillo" etiqueta="Buscar platillo">
          <input {...atributos("busca-platillo")} type="search" autoComplete="off" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </Campo>
        {vistos.size === 0 && <p>Ningún platillo se llama así.</p>}
        {[...vistos].map(([categoria, lista]) => (
          <section key={categoria} aria-label={categoria}>
            <h3 className="mb-1 font-titulo text-xl">{categoria}</h3>
            <ul>
              {lista.map((p) => {
                const e = elegidos[p.id];
                return (
                  <li key={p.id} className="py-1.5">
                    <div className="flex min-h-11 items-center justify-between gap-4">
                      <span className="min-w-0 leading-snug"><span className="font-semibold">{p.nombre}</span> <span className="text-suave tabular-nums">{p.disponible ? pesos(p.precio) : "Agotado"}</span></span>
                      {e ? <Cantidad valor={e.cantidad} nombre={p.nombre} maximo={p.disponible ? 50 : e.cantidad} onCambio={(d) => cambiar(p.id, { cantidad: e.cantidad + d })} className="w-29 shrink-0 bg-niebla" />
                        : p.disponible && <button type="button" aria-label={`Agregar ${p.nombre}`} onClick={() => cambiar(p.id, { cantidad: 1 })} className="grid size-11 shrink-0 place-items-center rounded-lg bg-niebla"><Signo mas /></button>}
                    </div>
                    {e && <input className="campo mt-1.5" aria-label={`Nota para ${p.nombre}`} placeholder="Nota para la cocina" maxLength={200} value={e.notas} onChange={(ev) => cambiar(p.id, { notas: ev.target.value })} />}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </Hoja>
  );
}

export function HojaCambiar({ abierta, onCerrar, mesa, mesero, cuenta, mesas, onIr }: DeMesa & { mesas: MesaMesero[]; onIr: (numero: number) => void }) {
  const [error, setError] = useState("");
  const libres = mesas.filter((m) => !m.cuenta);
  async function cambiar(m: MesaMesero) {
    const r = await mesero.ejecutar("cambiar_mesa", { p_cuenta: cuenta.id, p_mesa: m.id });
    if (!r.ok) return setError(r.mensaje);
    onIr(m.numero);
  }
  return (
    <Hoja abierta={abierta} titulo={`Cambiar la mesa ${mesa}`} onCerrar={onCerrar}>
      <p className="mb-5 text-suave">{libres.length ? "Elige a dónde se pasan. Sus celulares siguen en la misma cuenta; no tienen que escanear otra vez." : "No hay mesas libres."}</p>
      <ul className="grid grid-cols-4 gap-2.5">
        {libres.map((m) => <li key={m.id}><button type="button" aria-label={`Pasar a la mesa ${m.numero}`} disabled={mesero.ocupado} onClick={() => cambiar(m)} className="min-h-16 w-full rounded-xl bg-niebla font-titulo text-2xl disabled:opacity-60">{m.numero}</button></li>)}
      </ul>
      <div className="mt-4"><Falla>{error}</Falla></div>
    </Hoja>
  );
}

export function HojaCerrar({ abierta, onCerrar, mesa, mesero, cuenta: c, onCerrada }: DeMesa & { onCerrada: () => void }) {
  const [error, setError] = useState("");
  const conSaldo = c.saldo > 0;
  const porServir = c.pedidos.filter((p) => !["entregado", "cancelado"].includes(p.estado)).length;
  async function confirmar() {
    const r = await mesero.ejecutar("cerrar_cuenta", { p_cuenta: c.id, p_con_saldo: conSaldo });
    if (!r.ok) return setError(r.mensaje);
    onCerrada();
  }
  return (
    <Hoja abierta={abierta} titulo={`¿Cerrar la mesa ${mesa}?`} onCerrar={onCerrar}>
      <div className="grid gap-5">
        <p className="text-lg">{conSaldo ? `Faltan ${pesos(c.saldo)} por cobrar. Quedará registrado que la cerraste así.` : "Sus celulares ya no podrán pedir en esta cuenta. No se puede volver a abrir."}</p>
        {porServir > 0 && <p className="text-lg font-semibold">{porServir === 1 ? "Hay un pedido" : `Hay ${porServir} pedidos`} sin marcar como servido.</p>}
        <Falla>{error}</Falla>
        <Boton onClick={confirmar} disabled={mesero.ocupado} className="w-full">{conSaldo ? "Cerrar sin cobrar" : "Cerrar mesa"}</Boton>
      </div>
    </Hoja>
  );
}

export function HojaAnular({ abierta, onCerrar, mesero, cobro }: Comun & { mesa: number; mesero: Mesero; cobro?: CobroHecho }) {
  const [error, setError] = useState("");
  async function confirmar() {
    const r = await mesero.ejecutar("anular_cobro", { p_cobro: cobro!.id });
    if (!r.ok) return setError(r.mensaje);
    onCerrar();
  }
  return (
    <Hoja abierta={abierta && !!cobro} titulo="¿Anular este cobro?" onCerrar={onCerrar}>
      <div className="grid gap-5">
        <p className="text-lg">{cobro && `Los ${pesos(cobro.importe)} vuelven a quedar por cobrar.`} Si fue con tarjeta, cancélalo también en la terminal.</p>
        <Falla>{error}</Falla>
        <Boton onClick={confirmar} disabled={mesero.ocupado || !cobro} className="w-full">Anular cobro</Boton>
      </div>
    </Hoja>
  );
}

export function HojaOpciones({ abierta, onCerrar, estado, onAsignar, onSalir }: Comun & { estado: EstadoMesero; onAsignar: () => void; onSalir: () => void }) {
  const sonido = useSonido("mesero");
  return (
    <Hoja abierta={abierta} titulo={estado.yo.nombre} onCerrar={onCerrar}>
      <div className="grid gap-5">
        <label className="flex min-h-11 items-center gap-3 text-lg">
          <input type="checkbox" checked={sonido} onChange={(e) => cambiarSonido("mesero", e.target.checked)} className="size-6 accent-oscuro" />
          Sonar cuando me llamen o algo esté listo
        </label>
        <p className="text-suave">Deja esta pantalla abierta: con el celular bloqueado no llegan los avisos.</p>
        {estado.yo.encargado && <Boton tono="oscuro" onClick={onAsignar} className="w-full">Asignar mesas</Boton>}
        <button type="button" onClick={onSalir} className="min-h-11 underline underline-offset-5">Salir de mi cuenta</button>
      </div>
    </Hoja>
  );
}

export function HojaAsignar({ abierta, onCerrar, estado, mesero }: Comun & { estado: EstadoMesero; mesero: Mesero }) {
  const [elegido, setElegido] = useState("");
  const [error, setError] = useState("");
  const persona = estado.equipo.find((p) => p.id === elegido) ?? estado.equipo[0];
  if (!persona) return null;
  return (
    <Hoja abierta={abierta} titulo="Asignar mesas" onCerrar={onCerrar}>
      <div className="grid gap-5">
        <p className="text-suave">Los avisos le llegan primero a quien tiene la mesa. A los 2 minutos, o si nadie la tiene, a todos.</p>
        <Campo id="persona" etiqueta="¿Quién atiende?">
          <select id="persona" className="campo" value={persona.id} onChange={(e) => setElegido(e.target.value)}>
            {estado.equipo.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        </Campo>
        <ul className="grid grid-cols-4 gap-2.5">
          {estado.mesas.map((m) => (
            <li key={m.id}>
              <button type="button" aria-label={`Mesa ${m.numero}`} aria-pressed={persona.mesas.includes(m.id)} disabled={mesero.ocupado} onClick={async () => { const r = await mesero.ejecutar("asignar_mesa", { p_usuario: persona.id, p_mesa: m.id, p_asignar: !persona.mesas.includes(m.id) }); setError(r.ok ? "" : r.mensaje); }} className="min-h-16 w-full rounded-xl bg-niebla font-titulo text-2xl aria-pressed:bg-oscuro aria-pressed:text-white">{m.numero}</button>
            </li>
          ))}
        </ul>
        <Falla>{error}</Falla>
      </div>
    </Hoja>
  );
}
