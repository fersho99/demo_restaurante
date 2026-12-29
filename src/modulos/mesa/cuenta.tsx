"use client";

import { useState } from "react";
import { pesos, sumar } from "@/lib/formato";
import type { EstadoPedido } from "@/modulos/pedido/datos";
import { ACCION, Boton } from "@/ui/boton";
import { cancelarCobro } from "./acciones";
import type { Cobro, EstadoUnido, PartidaCuenta } from "./datos";
import { Encabezado } from "./encabezado";
import { Falla } from "@/ui/hoja";
import type { Mesa } from "./usar-mesa";

const ESTADOS: Record<EstadoPedido, string> = { recibido: "Enviado a cocina", en_cocina: "Preparándose", listo: "Listo para servir", entregado: "En tu mesa", cancelado: "Cancelado" };
type Renglon = PartidaCuenta & { estado: EstadoPedido };

type Props = { codigo: string; mesa: Mesa; cuenta: EstadoUnido; noticia: string; onPagar: () => void; onReservacion: () => void };

export function CuentaMesa({ codigo, mesa, cuenta: c, noticia, onPagar, onReservacion }: Props) {
  const renglones = c.pedidos.flatMap((p) => p.partidas.map((x) => ({ ...x, estado: p.estado, comensal: p.comensal })));
  const propios = (id: string) => renglones.filter((r) => r.comensal === id && !r.compartida);
  // Primero lo mío; quien no ha pedido nada propio no ocupa lugar.
  const personas = c.comensales.toSorted((a, b) => Number(b.id === c.yo) - Number(a.id === c.yo)).filter((p) => propios(p.id).length);
  const comunes = renglones.filter((r) => r.compartida);
  const mio = c.cobros.find((x) => x.comensal === c.yo);
  const libre = Math.round((c.saldo - sumar(c.cobros.map((x) => x.importe))) * 100) > 0;

  return (
    <>
      <Encabezado titulo="Mi cuenta" mesa={c.mesa} angosto />
      <div className="mx-auto grid max-w-[680px] gap-9 px-5 pt-4">
        {noticia && <p role="status" className="-mx-5 bg-oscuro px-5 py-4 text-lg font-bold text-white">{noticia}</p>}
        {mio && <CobroPedido codigo={codigo} mesa={mesa} cobro={mio} enCaja={!!c.en_caja} />}
        {c.cobros.filter((x) => x !== mio).map((x, i) => (
          <p key={i} className="-mb-4 text-lg leading-snug">{c.comensales.find((p) => p.id === x.comensal)?.nombre ?? "Alguien"} va a pagar {pesos(x.importe)} {x.forma === "efectivo" ? "en efectivo" : "con tarjeta"}.</p>
        ))}
        {!renglones.length && (
          <div className="grid justify-items-start gap-5 pt-4">
            <p className="text-lg">Todavía no piden nada. Lo que cada quien mande a cocina va a aparecer aquí.</p>
            <Boton href="#menu">Ver el menú</Boton>
          </div>
        )}
        {personas.map((p) => <Grupo key={p.id} nombre={p.id === c.yo ? `${p.nombre} (tú)` : p.nombre} renglones={propios(p.id)} />)}
        {comunes.length > 0 && <Grupo nombre="Para compartir" renglones={comunes} />}
        {renglones.length > 0 && (
          <section aria-label="Total de la mesa" className="grid gap-1.5 text-lg">
            <Fila nombre="Total de la mesa" valor={pesos(c.total)} />
            {c.reservacion && c.anticipo > 0 && <Fila nombre={`Anticipo de la reservación ${c.reservacion.folio}`} valor={`−${pesos(c.anticipo)}`} />}
            {c.cobrado > 0 && <Fila nombre="Ya pagado" valor={`−${pesos(c.cobrado)}`} />}
            {(c.anticipo > 0 || c.cobrado > 0) && <Fila nombre="Falta por pagar" valor={pesos(c.saldo)} fuerte />}
            {c.comensales.length > 1 && c.saldo > 0 && <Fila nombre="Te toca a ti" valor={pesos(c.mio)} fuerte={!c.anticipo && !c.cobrado} />}
          </section>
        )}
        <div className="grid gap-4">
          {libre && !mio && <Boton onClick={onPagar} className="orilla">Quiero pagar</Boton>}
          <div className="flex flex-wrap justify-between gap-x-6">
            {renglones.length > 0 && <a href="#menu" className={`${ACCION} text-lg`}>Pedir algo más</a>}
            {!c.reservacion && !c.cobrado && <button type="button" onClick={onReservacion} className={`${ACCION} text-lg`}>Tengo una reservación</button>}
          </div>
        </div>
        {c.reservacion && <p className="-mt-4 text-suave">Reservación {c.reservacion.folio} a nombre de {c.reservacion.nombre}.</p>}
      </div>
    </>
  );
}

function Grupo({ nombre, renglones }: { nombre: string; renglones: Renglon[] }) {
  return (
    <section aria-label={nombre}>
      <h2 className="mb-3 flex items-baseline justify-between gap-4 text-2xl leading-tight font-bold">
        <span className="min-w-0 break-words">{nombre}</span>
        <span className="tabular-nums">{pesos(sumar(renglones.filter((r) => r.estado !== "cancelado").map((r) => r.importe)))}</span>
      </h2>
      <ul className="grid gap-3.5">
        {renglones.map((r, i) => (
          <li key={i} className="flex justify-between gap-4 leading-snug">
            <span className="min-w-0">
              <span className={r.estado === "cancelado" ? "line-through" : ""}>{r.cantidad > 1 && `${r.cantidad} x `}{r.nombre}</span>
              {r.notas && <span className="block break-words text-suave">{r.notas}</span>}
              <span className={`block ${r.estado === "en_cocina" || r.estado === "listo" ? "font-bold text-acento" : "text-suave"}`}>{ESTADOS[r.estado]}</span>
            </span>
            <span className={`tabular-nums ${r.estado === "cancelado" ? "line-through" : ""}`}>{pesos(r.importe)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const Fila = ({ nombre, valor, fuerte = false }: { nombre: string; valor: string; fuerte?: boolean }) => (
  <p className={`flex items-baseline justify-between gap-4 ${fuerte ? "mt-1.5 font-titulo text-[1.875rem] leading-[1.05]" : ""}`}><span>{nombre}</span><span className="tabular-nums">{valor}</span></p>
);

function CobroPedido({ codigo, mesa, cobro: c, enCaja }: { codigo: string; mesa: Mesa; cobro: Cobro; enCaja: boolean }) {
  const [error, setError] = useState("");
  const enCamino = c.estado === "en_camino";
  async function cancelar() {
    const r = await mesa.ejecutar(() => cancelarCobro(codigo));
    setError(r.ok ? "" : r.mensaje);
  }
  return (
    <section aria-label="Tu pago" className="-mx-5 bg-oscuro p-5 text-white [&_[role=alert]]:text-white">
      <p role="status" className="font-titulo text-[1.875rem] leading-[1.05]">
        {enCaja ? "Pasa a la caja a pagar" : enCamino ? (c.forma === "tarjeta" ? "Tu mesero va en camino con la terminal" : "Tu mesero va en camino") : "Avisamos a tu mesero"}
      </p>
      <p className="mt-2 text-lg">Vas a pagar {pesos(c.importe)} {c.forma === "efectivo" ? "en efectivo" : "con tarjeta"}{c.paga_con ? `, con ${pesos(c.paga_con)}. ${enCaja ? "Te darán" : "Te llevan"} ${pesos(sumar([c.paga_con, -c.importe]))} de cambio.` : "."}</p>
      {!enCamino && <button type="button" onClick={cancelar} disabled={mesa.ocupado} className={`${ACCION} mt-2`}>Cambiar o cancelar</button>}
      <Falla>{error}</Falla>
    </section>
  );
}
