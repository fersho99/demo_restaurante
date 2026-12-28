"use client";

import { useState } from "react";
import { pesos, sumar } from "@/lib/formato";
import { fechaLarga } from "@/modulos/reservas/horas";
import { hora12 } from "@/modulos/sucursal/horario";
import { Boton } from "@/ui/boton";
import { type Caja, type CuentaCaja, type PedidoCaja, rato, type Turno } from "./datos";
import { HojaAbrir, HojaAnular, HojaCobro, HojaCorte } from "./hojas-caja";
import type { Mostrador } from "./pantalla";
import { Bloque, Dato, ENLACE, FUERTE, SUAVE } from "./piezas";

type Abierta = { hoja: "abrir" | "corte" } | { hoja: "cuenta" | "pedido" | "anular"; id: string };

export function ParteCaja({ caja, encargado, mostrador }: { caja: Caja; encargado: boolean; mostrador: Mostrador }) {
  const [hoja, setHoja] = useState<{ a: Abierta; visible: boolean; vez: number }>();
  const abierta = hoja?.a;
  const vez = hoja?.vez;
  const ve = (h: Abierta["hoja"]) => !!hoja?.visible && hoja.a.hoja === h;
  const abrir = (a: Abierta) => setHoja((h) => ({ a, visible: true, vez: (h?.vez ?? 0) + 1 }));
  const cerrar = () => setHoja((h) => h && { ...h, visible: false });
  const id = abierta && "id" in abierta ? abierta.id : "";
  const cuenta = abierta?.hoja === "cuenta" ? caja.cuentas.find((c) => c.id === id) : undefined;
  const pedido = abierta?.hoja === "pedido" ? caja.pedidos.find((p) => p.id === id) : undefined;
  const cobro = abierta?.hoja === "anular" ? caja.turno?.cobros.find((c) => c.id === id) : undefined;
  const cuentas = caja.cuentas.toSorted((a, b) => Number(b.piden.length > 0) - Number(a.piden.length > 0));
  const comun = { mostrador, onCerrar: cerrar };

  async function hacer(tarea: ReturnType<Mostrador["hacer"]>, texto: string) {
    const r = await tarea;
    mostrador.avisar({ texto: r.ok ? texto : r.mensaje });
  }

  return (
    <>
      <h1 className="py-5 text-[2rem] leading-tight font-bold sm:text-[2.5rem]">Caja</h1>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
        <div className="grid grid-cols-1 gap-4 max-lg:order-last">
          <Bloque titulo="Mesas por cobrar">
            {!cuentas.length && <p className="text-lg text-suave">Ninguna mesa tiene consumo por ahora.</p>}
            <ul className="grid grid-cols-1 gap-6">
              {cuentas.map((c) => (
                <RenglonCuenta key={c.id} cuenta={c} ocupado={mostrador.ocupado} onCobrar={() => abrir({ hoja: "cuenta", id: c.id })} onCerrar={() => void hacer(mostrador.hacer("caja_cerrar_cuenta", { p_cuenta: c.id }), `Mesa ${c.mesa} cerrada. Ya está libre.`)} />
              ))}
            </ul>
          </Bloque>
          <Bloque titulo="Para llevar y a domicilio">
            {!caja.pedidos.length && <p className="text-lg text-suave">No hay pedidos por entregar ni por cobrar.</p>}
            <ul className="grid grid-cols-1 gap-6">
              {caja.pedidos.map((p) => (
                <RenglonPedido key={p.id} pedido={p} ocupado={mostrador.ocupado} onCobrar={() => abrir({ hoja: "pedido", id: p.id })} onEntregar={() => void hacer(mostrador.hacer("caja_entregar", { p_pedido: p.id }), `Pedido ${p.folio} entregado.`)} />
              ))}
            </ul>
          </Bloque>
        </div>
        <div className="grid grid-cols-1 gap-4">
          {caja.turno ? <TurnoAbierto turno={caja.turno} encargado={encargado} onCorte={() => abrir({ hoja: "corte" })} onAnular={(x) => abrir({ hoja: "anular", id: x })} /> : (
            <Bloque titulo="La caja está cerrada" oscuro>
              <p className="mb-5 text-lg leading-snug">Ábrela con el efectivo que hay en el cajón. Al final del turno te dice si falta o sobra.</p>
              <Boton onClick={() => abrir({ hoja: "abrir" })} className="w-full">Abrir caja</Boton>
            </Bloque>
          )}
          {caja.ultimo && (
            <Bloque titulo="Último corte">
              <p className="mb-3 text-suave first-letter:uppercase">{fechaLarga(caja.ultimo.fecha)}, {hora12(caja.ultimo.hora)}{caja.ultimo.cerro && `, ${caja.ultimo.cerro}`}</p>
              <div className="grid gap-1.5 text-lg">
                <Dato nombre="Efectivo contado" valor={pesos(caja.ultimo.efectivo)} />
                <Dato nombre="Tarjeta" valor={pesos(caja.ultimo.tarjeta)} />
              </div>
              <Diferencia monto={sumar([caja.ultimo.dif_efectivo, caja.ultimo.dif_tarjeta])} />
            </Bloque>
          )}
        </div>
      </div>

      <HojaAbrir key={`a${vez}`} {...comun} abierta={ve("abrir")} />
      {caja.turno && <HojaCorte key={`c${vez}`} {...comun} abierta={ve("corte")} turno={caja.turno} />}
      {cuenta && <HojaCobro key={`k${vez}`} {...comun} abierta={ve("cuenta")} cuenta={cuenta} />}
      {pedido && <HojaCobro key={`p${vez}`} {...comun} abierta={ve("pedido")} pedido={pedido} />}
      {cobro && <HojaAnular key={`n${vez}`} {...comun} abierta={ve("anular")} cobro={cobro} />}
    </>
  );
}

export const Diferencia = ({ monto }: { monto: number }) => (
  <p className={`mt-3 text-xl font-bold ${monto < 0 ? "text-error" : ""}`}>{monto === 0 ? "Todo cuadra" : monto < 0 ? `Faltan ${pesos(-monto)}` : `Sobran ${pesos(monto)}`}</p>
);

function RenglonCuenta({ cuenta: c, ocupado, onCobrar, onCerrar }: { cuenta: CuentaCaja; ocupado: boolean; onCobrar: () => void; onCerrar: () => void }) {
  return (
    <li data-cuenta={c.mesa} className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <div className="min-w-0 flex-1 basis-56 leading-snug">
        <h3 className="text-lg font-bold">Mesa {c.mesa}</h3>
        {c.piden.map((s) => <p key={s.id} className="font-bold text-acento-fuerte">{s.quien ?? "La mesa"} quiere pagar {pesos(s.importe)} {s.forma === "efectivo" ? "en efectivo" : "con tarjeta"}</p>)}
        <p className="text-suave">{[c.mesero && `Atiende ${c.mesero}`, `abierta hace ${rato(c.minutos)}`, c.anticipo > 0 && `anticipo de ${pesos(c.anticipo)}`, c.cobrado > 0 && `ya pagaron ${pesos(c.cobrado)}`].filter(Boolean).join(", ")}</p>
      </div>
      {c.saldo > 0 ? <button type="button" onClick={onCobrar} aria-label={`Cobrar ${pesos(c.saldo)}, mesa ${c.mesa}`} className={`${FUERTE} max-sm:w-full sm:min-w-40`}>Cobrar {pesos(c.saldo)}</button>
        : <button type="button" disabled={ocupado} onClick={onCerrar} aria-label={`Cerrar mesa ${c.mesa}`} className={`${SUAVE} max-sm:w-full sm:min-w-40`}>Pagada, cerrar mesa</button>}
    </li>
  );
}

const ESTADOS = { recibido: "En espera de cocina", en_cocina: "Preparándose", listo: "Listo", entregado: "Ya se entregó", cancelado: "Cancelado" } as const;

function RenglonPedido({ pedido: p, ocupado, onCobrar, onEntregar }: { pedido: PedidoCaja; ocupado: boolean; onCobrar: () => void; onEntregar: () => void }) {
  const debe = p.pago === "al_recibir";
  return (
    <li data-pedido={p.folio} className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <div className="min-w-0 flex-1 basis-56 leading-snug">
        <h3 className="text-lg font-bold wrap-anywhere">{p.nombre}, pedido {p.folio}</h3>
        <p className={p.estado === "listo" ? "font-bold text-acento-fuerte" : ""}>{ESTADOS[p.estado]}, {p.entrega === "recoger" ? "pasa por él" : "a domicilio"}{p.estado !== "entregado" && `, hace ${rato(p.minutos)}`}</p>
        <p className="wrap-anywhere text-suave">{p.partidas.map((x) => (x.cantidad > 1 ? `${x.cantidad} ${x.nombre}` : x.nombre)).join(", ")}</p>
        {p.direccion && <p className="wrap-anywhere text-suave">{p.direccion}</p>}
        {!debe && <p className="text-suave">{pesos(p.total)}, {p.pago === "simulado" ? "pago de prueba en línea" : "ya pagado"}</p>}
      </div>
      <div className="flex gap-2.5 max-sm:w-full max-sm:*:flex-1">
        {p.estado === "listo" && <button type="button" disabled={ocupado} onClick={onEntregar} aria-label={`Entregado, pedido ${p.folio}`} className={debe ? SUAVE : FUERTE}>Entregado</button>}
        {debe && <button type="button" onClick={onCobrar} aria-label={`Cobrar ${pesos(p.total)}, pedido ${p.folio}`} className={FUERTE}>Cobrar {pesos(p.total)}</button>}
      </div>
    </li>
  );
}

function TurnoAbierto({ turno: t, encargado, onCorte, onAnular }: { turno: Turno; encargado: boolean; onCorte: () => void; onAnular: (id: string) => void }) {
  return (
    <Bloque titulo="Este turno">
      <p className="mb-3 text-suave">{t.abrio ? `${t.abrio} abrió` : "Abierto"} a las {hora12(t.desde)}</p>
      <div className="grid gap-1.5 text-lg">
        <Dato nombre="Cobrado en efectivo" valor={pesos(t.efectivo)} />
        <Dato nombre="Cobrado con tarjeta" valor={pesos(t.tarjeta)} />
        <Dato nombre="Había en el cajón" valor={pesos(t.fondo)} />
        <div className="mt-2"><Dato nombre="Debe haber en el cajón" valor={pesos(sumar([t.fondo, t.efectivo]))} fuerte /></div>
      </div>
      <button type="button" onClick={onCorte} className={`${SUAVE} mt-5 w-full`}>Hacer corte</button>
      {t.cobros.length > 0 && (
        <details className="mt-3">
          <summary className="w-fit leading-11 underline underline-offset-5">Ver los cobros ({t.cobros.length})</summary>
          <ul className="grid grid-cols-1 gap-4 pt-2">
            {t.cobros.map((c) => (
              <li key={c.id} className="leading-snug">
                <p className={`flex justify-between gap-4 ${c.anulado ? "text-suave line-through" : "font-semibold"}`}><span>{c.mesa ? `Mesa ${c.mesa}` : `Pedido ${c.pedido}`}</span><span className="tabular-nums">{pesos(c.importe)}</span></p>
                <p className="flex flex-wrap items-baseline justify-between gap-x-4 text-suave">
                  <span>{hora12(c.hora)}, {c.forma}{c.quien && `, ${c.quien}`}{c.anulado && ", anulado"}</span>
                  {encargado && c.anulable && !c.anulado && <button type="button" onClick={() => onAnular(c.id)} aria-label={`Anular el cobro de ${pesos(c.importe)}`} className={ENLACE}>Anular</button>}
                </p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Bloque>
  );
}
