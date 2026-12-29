"use client";

import { useState } from "react";
import { pesos } from "@/lib/formato";
import { ACCION, Boton } from "@/ui/boton";
import { Campo, Falla, Hoja } from "@/ui/hoja";
import { type EstadoCocina, espera, type PedidoCocina, type PlatilloCocina, quien, titulo } from "./datos";

const PAGO: Record<string, string> = { al_recibir: "falta cobrar", simulado: "pago de prueba", pagado: "ya está pagado" };

type Pedido = { pedido: PedidoCocina | undefined; encargado: boolean; onCerrar: () => void; onMover: (p: PedidoCocina, a: "recibido" | "en_cocina" | "cancelado") => void };

/** Para corregir un toque equivocado. El encargado ve además los datos del cliente y puede cancelar. */
export function HojaPedido({ pedido: p, encargado, onCerrar, onMover }: Pedido) {
  const [seguro, setSeguro] = useState(false);
  if (!p) return null;
  const regresar = p.estado === "listo" ? (["en_cocina", "Regresar a preparación"] as const) : p.estado === "en_cocina" ? (["recibido", "Regresar a nuevos"] as const) : null;
  const c = p.contacto;
  return (
    <Hoja abierta titulo={titulo(p)} onCerrar={onCerrar} pie={seguro ? <Boton barra onClick={() => onMover(p, "cancelado")}>Sí, cancelar el pedido</Boton> : regresar && <Boton barra tono="oscuro" onClick={() => onMover(p, regresar[0])}>{regresar[1]}</Boton>}>
      <div className="grid grid-cols-1 gap-6">
        <p className="text-lg break-words">{quien(p)}{p.entrega === "mesa" && `, pedido ${p.folio}`}. {p.minutos < 1 ? "Acaba de llegar" : `Llegó hace ${espera(p.minutos)}`}.</p>
        {p.notas && <p className="text-lg font-bold break-words text-error">{p.notas}</p>}
        <ul className="grid gap-2.5 text-lg">
          {p.partidas.map((x) => (
            <li key={x.id} className="grid grid-cols-[2rem_minmax(0,1fr)]">
              <span className="font-bold tabular-nums">{x.cantidad}</span>
              <span className="min-w-0 break-words">{x.nombre}{x.notas && <span className="block font-bold text-error">{x.notas}</span>}</span>
            </li>
          ))}
        </ul>
        {c && (
          <div className="grid grid-cols-1 gap-1 text-lg">
            <p className="font-bold">{pesos(c.total)}{!p.con_mesero && `, ${PAGO[c.pago] ?? c.pago}`}</p>
            {c.telefono && <a href={`tel:${c.telefono}`} className={ACCION}>{c.telefono}</a>}
            {c.direccion && <p className="break-words">{c.direccion}</p>}
          </div>
        )}
        {encargado && (seguro ? (
          <p className="text-lg font-bold">{p.con_mesero ? "Se quita de la cuenta de la mesa y el cliente lo ve cancelado. No se puede deshacer." : "El cliente lo ve cancelado. No se puede deshacer y el pago no se devuelve solo."}</p>
        ) : <button type="button" onClick={() => setSeguro(true)} className={`${ACCION} justify-self-start`}>Cancelar el pedido</button>)}
      </div>
    </Hoja>
  );
}

const simple = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

type Agotar = { falla: string; abierta: boolean; estado: EstadoCocina; onCerrar: () => void; onCambiar: (p: PlatilloCocina) => void };

export function HojaAgotar({ falla, abierta, estado, onCerrar, onCambiar }: Agotar) {
  const [busca, setBusca] = useState("");
  const visibles = estado.platillos.filter((p) => simple(p.nombre).includes(simple(busca.trim())));
  const agotados = visibles.filter((p) => !p.disponible);
  const categorias = [...new Set(visibles.map((p) => p.categoria))];
  const grupos = [
    ...(agotados.length ? [{ nombre: "Agotados", lista: agotados }] : []),
    ...categorias.map((nombre) => ({ nombre, lista: visibles.filter((p) => p.disponible && p.categoria === nombre) })),
  ].filter((g) => g.lista.length);
  return (
    <Hoja abierta={abierta} titulo="¿Qué se acabó?" onCerrar={onCerrar}>
      <div className="grid grid-cols-1 gap-7">
        <Campo id="busca" etiqueta="Buscar platillo"><input id="busca" type="search" className="campo" autoComplete="off" value={busca} onChange={(e) => setBusca(e.target.value)} /></Campo>
        <Falla>{falla}</Falla>
        {grupos.map((g) => (
          <section key={g.nombre} aria-label={g.nombre}>
            <h3 className="font-semibold text-suave">{g.nombre}</h3>
            <ul className="mt-2 grid gap-1">
              {g.lista.map((p) => (
                <li key={p.id} className="flex min-h-14 items-center justify-between gap-4">
                  <span className="min-w-0 text-lg font-bold break-words">{p.nombre}</span>
                  <button type="button" onClick={() => onCambiar(p)} aria-label={`${p.disponible ? "Se acabó" : "Ya hay"}, ${p.nombre}`} className={`${ACCION} min-h-12 shrink-0 ${p.disponible ? "" : "text-acento"}`}>{p.disponible ? "Se acabó" : "Ya hay"}</button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {!grupos.length && <p className="text-lg">Ningún platillo se llama así.</p>}
      </div>
    </Hoja>
  );
}
