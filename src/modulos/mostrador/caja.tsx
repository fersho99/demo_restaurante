"use client";

import { type ReactNode, useState } from "react";
import { pesos, sumar } from "@/lib/formato";
import { fechaLarga } from "@/modulos/reservas/horas";
import { hora12 } from "@/modulos/sucursal/horario";
import { ACCION, Boton } from "@/ui/boton";
import { DOS_PARTES, LADO, TITULO } from "@/ui/partes";
import { type Caja, type Corte, type CuentaCaja, enCajon, type PedidoCaja, rato, type Turno } from "./datos";
import { HojaAbrir, HojaAnular, HojaAnularGasto, HojaCobro, HojaCorte, HojaGasto } from "./hojas-caja";
import type { Mostrador } from "./pantalla";
import { Dato, FILA } from "./piezas";

type Abierta = { hoja: "abrir" | "corte" | "gasto" } | { hoja: "cuenta" | "pedido" | "anular" | "anular-gasto"; id: string };

export function ParteCaja({ caja, encargado, mostrador, encabezado }: { caja: Caja; encargado: boolean; mostrador: Mostrador; encabezado: ReactNode }) {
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
  const gasto = abierta?.hoja === "anular-gasto" ? caja.turno?.gastos?.find((g) => g.id === id) : undefined;
  const cuentas = caja.cuentas.toSorted((a, b) => Number(b.piden.length > 0) - Number(a.piden.length > 0));
  const falta = sumar([...caja.cuentas.map((c) => Math.max(0, c.saldo)), ...caja.pedidos.filter((p) => p.pago === "al_recibir").map((p) => p.total)]);
  const comun = { mostrador, onCerrar: cerrar };

  async function hacer(tarea: ReturnType<Mostrador["hacer"]>, texto: string) {
    const r = await tarea;
    mostrador.avisar({ texto: r.ok ? texto : r.mensaje });
  }

  return (
    <div className={DOS_PARTES}>
      <div className="min-w-0 pb-10">
        {encabezado}
        <h1 className={`${TITULO} px-5 pt-3 pb-5 md:px-8`}>{falta > 0 ? `Faltan ${pesos(falta)} por cobrar` : "No falta nada por cobrar"}</h1>
        <section aria-label="Mesas por cobrar">
          {!cuentas.length && <p className="px-5 text-lg text-suave md:px-8">Ninguna mesa tiene consumo por ahora.</p>}
          <ul>
            {cuentas.map((c) => (
              <RenglonCuenta key={c.id} cuenta={c} ocupado={mostrador.ocupado} onCobrar={() => abrir({ hoja: "cuenta", id: c.id })} onCerrar={() => void hacer(mostrador.hacer("caja_cerrar_cuenta", { p_cuenta: c.id }), `Mesa ${c.mesa} cerrada. Ya está libre.`)} />
            ))}
          </ul>
        </section>
        {caja.pedidos.length > 0 && (
          <section aria-label="Para llevar y a domicilio" className="pt-8">
            <h2 className="px-5 text-lg font-semibold text-suave sm:pl-31">Para llevar y a domicilio</h2>
            <ul>
              {caja.pedidos.map((p) => (
                <RenglonPedido key={p.id} pedido={p} ocupado={mostrador.ocupado} onCobrar={() => abrir({ hoja: "pedido", id: p.id })} onEntregar={() => void hacer(mostrador.hacer("caja_entregar", { p_pedido: p.id }), `Pedido ${p.folio} entregado.`)} />
              ))}
            </ul>
          </section>
        )}
      </div>

      {caja.turno ? <TurnoAbierto turno={caja.turno} ultimo={caja.ultimo} encargado={encargado} onAbrir={abrir} /> : (
        <aside aria-label="La caja está cerrada" className={`${LADO} max-lg:order-first`}>
          <div className="grid gap-6 px-5 pt-7 pb-8 md:px-7">
            <h2 className={TITULO}>La caja está cerrada</h2>
            <p className="text-lg leading-snug">Ábrela con el efectivo que hay en el cajón. Al final del turno te dice si falta o sobra.</p>
            {caja.ultimo && <UltimoCorte corte={caja.ultimo} />}
          </div>
          <Boton barra onClick={() => abrir({ hoja: "abrir" })} className="mt-auto md:px-7!">Abrir caja</Boton>
        </aside>
      )}

      <HojaAbrir key={`a${vez}`} {...comun} abierta={ve("abrir")} />
      {caja.turno && <HojaCorte key={`c${vez}`} {...comun} abierta={ve("corte")} turno={caja.turno} />}
      {caja.turno && <HojaGasto key={`g${vez}`} {...comun} abierta={ve("gasto")} turno={caja.turno} />}
      {cuenta && <HojaCobro key={`k${vez}`} {...comun} abierta={ve("cuenta")} cuenta={cuenta} />}
      {pedido && <HojaCobro key={`p${vez}`} {...comun} abierta={ve("pedido")} pedido={pedido} />}
      {cobro && <HojaAnular key={`n${vez}`} {...comun} abierta={ve("anular")} cobro={cobro} />}
      {gasto && <HojaAnularGasto key={`ng${vez}`} {...comun} abierta={ve("anular-gasto")} gasto={gasto} />}
    </div>
  );
}

export const cuadre = (monto: number) => (monto === 0 ? "Todo cuadra" : monto < 0 ? `Faltan ${pesos(-monto)}` : `Sobran ${pesos(monto)}`);

const UltimoCorte = ({ corte: c }: { corte: Corte }) => (
  <section aria-label="Último corte" className="grid gap-1 text-lg leading-snug">
    <h3 className="font-bold">Último corte: {cuadre(sumar([c.dif_efectivo, c.dif_tarjeta])).toLowerCase()}</h3>
    <p className="text-base text-white/80 first-letter:uppercase">{c.cerro ? `${c.cerro} contó` : "Se contaron"} {pesos(c.efectivo)} en efectivo y {pesos(c.tarjeta)} en la terminal, {fechaLarga(c.fecha)}, {hora12(c.hora)}</p>
  </section>
);

/** Todo el renglón se toca. En rojo y hasta arriba, quien ya pidió pagar. */
const TODO = "after:absolute after:inset-0";
const frase = (t: string) => `${t[0]!.toUpperCase()}${t.slice(1)}.`;

function RenglonCuenta({ cuenta: c, ocupado, onCobrar, onCerrar }: { cuenta: CuentaCaja; ocupado: boolean; onCobrar: () => void; onCerrar: () => void }) {
  const pide = c.piden.length > 0;
  const detalle = [`abierta hace ${rato(c.minutos)}`, pide && c.mesero && `atiende ${c.mesero}`, c.anticipo > 0 && `dejó ${pesos(c.anticipo)} de anticipo`, c.cobrado > 0 && `ya pagaron ${pesos(c.cobrado)}`].filter((x) => typeof x === "string");
  return (
    <li data-cuenta={c.mesa} className={`${FILA} min-h-26 items-center py-3.5 ${pide ? "bg-acento text-sobre-acento" : "hover:bg-niebla"}`}>
      <h3 className="text-[3.375rem] leading-none font-bold tracking-[-.03em] max-sm:self-start max-sm:text-[2.625rem]"><span className="sr-only">Mesa </span>{c.mesa}</h3>
      <div className="min-w-0 leading-snug sm:pr-5">
        {pide ? c.piden.map((s) => <p key={s.id} className="text-[1.1875rem] font-bold wrap-anywhere">{s.quien ?? "La mesa"} quiere pagar {pesos(s.importe)} {s.forma === "efectivo" ? "en efectivo" : "con tarjeta"}</p>)
          : <p className="text-[1.1875rem] font-bold wrap-anywhere">{c.mesero ? `Atiende ${c.mesero}` : "Sin mesero"}</p>}
        <p className={pide ? "" : "text-suave"}>{detalle.map(frase).join(" ")}</p>
      </div>
      <div className="flex items-center justify-between gap-4 max-sm:col-start-2 sm:grid sm:justify-items-end sm:gap-0">
        <span className="text-[2rem] leading-tight font-bold tabular-nums">{c.saldo > 0 ? pesos(c.saldo) : "Pagada"}</span>
        {c.saldo > 0 ? <button type="button" onClick={onCobrar} aria-label={`Cobrar ${pesos(c.saldo)}, mesa ${c.mesa}`} className={`${ACCION} ${TODO} text-lg`}>Cobrar</button>
          : <button type="button" disabled={ocupado} onClick={onCerrar} aria-label={`Cerrar mesa ${c.mesa}`} className={`${ACCION} ${TODO} text-lg`}>Cerrar mesa</button>}
      </div>
    </li>
  );
}

const ESTADOS = { recibido: "En espera de cocina", en_cocina: "Preparándose", listo: "Listo", entregado: "Ya se entregó", cancelado: "Cancelado" } as const;

function RenglonPedido({ pedido: p, ocupado, onCobrar, onEntregar }: { pedido: PedidoCaja; ocupado: boolean; onCobrar: () => void; onEntregar: () => void }) {
  const debe = p.pago === "al_recibir";
  return (
    <li data-pedido={p.folio} className="grid gap-x-6 px-5 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:pl-31 md:pr-8">
      <div className="min-w-0 leading-snug">
        <h3 className="text-[1.1875rem] font-bold wrap-anywhere">{p.nombre}, pedido {p.folio}</h3>
        <p className={p.estado === "listo" ? "font-bold text-acento" : ""}>{ESTADOS[p.estado]}, {p.entrega === "recoger" ? "pasa por él" : "a domicilio"}{p.estado !== "entregado" && `, hace ${rato(p.minutos)}`}</p>
        <p className="wrap-anywhere text-suave">{p.partidas.map((x) => (x.cantidad > 1 ? `${x.cantidad} ${x.nombre}` : x.nombre)).join(", ")}</p>
        {p.direccion && <p className="wrap-anywhere text-suave">{p.direccion}</p>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-6 sm:grid sm:content-start sm:justify-items-end">
        <p className="leading-snug tabular-nums"><span className={debe ? "text-2xl font-bold" : "text-suave"}>{pesos(p.total)}</span>{!debe && <span className="text-suave">, {p.pago === "simulado" ? "pago de prueba" : "ya pagado"}</span>}</p>
        <div className="flex gap-6">
          {p.estado === "listo" && <button type="button" disabled={ocupado} onClick={onEntregar} aria-label={`Entregado, pedido ${p.folio}`} className={`${ACCION} text-lg`}>Entregado</button>}
          {debe && <button type="button" onClick={onCobrar} aria-label={`Cobrar ${pesos(p.total)}, pedido ${p.folio}`} className={`${ACCION} text-lg`}>Cobrar</button>}
        </div>
      </div>
    </li>
  );
}

function TurnoAbierto({ turno: t, ultimo, encargado, onAbrir }: { turno: Turno; ultimo: Corte | null; encargado: boolean; onAbrir: (a: Abierta) => void }) {
  const total = pesos(enCajon(t));
  const gastos = t.gastos ?? [];
  const vigentes = gastos.filter((g) => !g.anulado);
  const movimientos = t.cobros.length + gastos.length;
  return (
    <aside aria-label="Este turno" className={LADO}>
      <div className="grid gap-6 px-5 pt-7 pb-8 md:px-7">
        <p className="text-white/80">{t.abrio ? `${t.abrio}, desde` : "Abierta desde"} {/^0?1[: ]/.test(hora12(t.desde)) ? "la" : "las"} {hora12(t.desde)}</p>
        <div>
          <h2 className="text-[1.1875rem] leading-snug">En el cajón debe haber</h2>
          {/* Una cantidad larga se achica para no cortarse. */}
          <p data-cajon className="leading-[1.05] font-bold tracking-[-.04em] tabular-nums" style={{ fontSize: `min(4.5rem, ${30 / total.length}rem)` }}>{total}</p>
        </div>
        <div className="grid gap-2 text-lg leading-snug">
          <Dato nombre="Había al abrir" valor={pesos(t.fondo)} />
          <Dato nombre="Cobrado en efectivo" valor={pesos(t.efectivo)} />
          {vigentes.length > 4 ? <Dato nombre={`${vigentes.length} gastos`} valor={`−${pesos(t.gastado ?? 0)}`} /> : vigentes.map((g) => <Dato key={g.id} nombre={g.motivo} valor={`−${pesos(g.importe)}`} />)}
          <div className="mt-4"><Dato nombre="En la terminal" valor={pesos(t.tarjeta)} /></div>
        </div>
        <div className="grid justify-items-start gap-1 text-lg">
          {/* Falta mientras no se aplique la migración de gastos. */}
          {t.gastos && <button type="button" onClick={() => onAbrir({ hoja: "gasto" })} className={ACCION}>Registrar gasto</button>}
          {movimientos > 0 && (
            <details className="w-full">
              <summary className="w-fit leading-11 underline underline-offset-5">Ver cobros{gastos.length > 0 && " y gastos"} ({movimientos})</summary>
              <ul className="grid grid-cols-1 gap-4 pt-2">
                {gastos.map((g) => (
                  <Movimiento key={g.id} nombre={g.motivo} valor={`−${pesos(g.importe)}`} anulado={g.anulado} detalle={[hora12(g.hora), g.quien, g.anulado && (g.anulo ? `lo anuló ${g.anulo}` : "anulado")]}>
                    {!g.anulado && <button type="button" onClick={() => onAbrir({ hoja: "anular-gasto", id: g.id })} aria-label={`Anular el gasto de ${pesos(g.importe)}, ${g.motivo}`} className={`${ACCION} text-base`}>Anular</button>}
                  </Movimiento>
                ))}
                {t.cobros.map((c) => (
                  <Movimiento key={c.id} nombre={c.mesa ? `Mesa ${c.mesa}` : `Pedido ${c.pedido}`} valor={pesos(c.importe)} anulado={c.anulado} detalle={[hora12(c.hora), c.forma, c.quien, c.anulado && "anulado"]}>
                    {encargado && c.anulable && !c.anulado && <button type="button" onClick={() => onAbrir({ hoja: "anular", id: c.id })} aria-label={`Anular el cobro de ${pesos(c.importe)}`} className={`${ACCION} text-base`}>Anular</button>}
                  </Movimiento>
                ))}
              </ul>
            </details>
          )}
        </div>
        {ultimo && <UltimoCorte corte={ultimo} />}
      </div>
      <Boton barra tono="oscuro" onClick={() => onAbrir({ hoja: "corte" })} className="mt-auto bg-[#3a3430]! md:px-7!">Hacer corte</Boton>
    </aside>
  );
}

const Movimiento = ({ nombre, valor, anulado, detalle, children }: { nombre: string; valor: string; anulado: boolean; detalle: (string | null | false)[]; children: ReactNode }) => (
  <li className="leading-snug">
    <div className={anulado ? "text-white/70 line-through" : "font-semibold"}><Dato nombre={nombre} valor={valor} /></div>
    <div className="flex flex-wrap items-center justify-between gap-x-4 text-base text-white/80"><span>{detalle.filter(Boolean).join(", ")}</span>{children}</div>
  </li>
);
