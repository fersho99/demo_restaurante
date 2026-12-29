"use client";

import { useState } from "react";
import { pesos, sumar } from "@/lib/formato";
import type { EstadoPedido } from "@/modulos/pedido/datos";
import { ACCION, Boton } from "@/ui/boton";
import { Falla } from "@/ui/hoja";
import { hace, RenglonAviso } from "./avisos";
import type { Aviso, CuentaMesa, EstadoMesero, MesaMesero, PedidoMesa } from "./datos";
import { HojaAgregar, HojaAnular, HojaCambiar, HojaCerrar, HojaCobrar, type ProductoMesero } from "./hojas";
import type { Mesero } from "./usar-mesero";

const ESTADOS: Record<EstadoPedido, string> = { recibido: "En espera de cocina", en_cocina: "Preparándose", listo: "Listo para llevar", entregado: "Servido", cancelado: "Cancelado" };

type Props = { mesa: MesaMesero; estado: EstadoMesero; mesero: Mesero; productos: ProductoMesero[]; onVolver: () => void; onIr: (numero: number) => void };

export function DetalleMesa({ mesa: m, estado, mesero, productos, onVolver, onIr }: Props) {
  const [hoja, setHoja] = useState<"cobrar" | "agregar" | "cambiar" | "cerrar" | "anular">();
  const [cobro, setCobro] = useState<Aviso>();
  /** Cada cobro empieza en blanco. */
  const [vez, setVez] = useState(0);
  const [anular, setAnular] = useState<string>();
  const [error, setError] = useState("");
  const c = m.cuenta;
  const avisos = estado.avisos.filter((a) => a.mesa_id === m.id);
  const cerrar = () => setHoja(undefined);
  const cobra = estado.yo.cobra !== false;
  const abrirCobro = (a?: Aviso) => {
    setError("");
    setCobro(a);
    setVez((v) => v + 1);
    setHoja("cobrar");
  };
  const comun = { mesero, onCerrar: cerrar, mesa: m.numero };

  return (
    <>
      <main className="pb-30">
        <header className="sticky top-0 z-5 bg-white"><div className="mx-auto flex max-w-[680px] items-center justify-between gap-4 px-5 pt-3 pb-2">
          <h1 className="text-[2.375rem] leading-none font-bold tracking-[-.02em]">Mesa {m.numero}</h1>
          <button type="button" onClick={onVolver} className={`${ACCION} shrink-0`}>Todas las mesas</button>
        </div></header>
        {avisos.length > 0 && <ul aria-label="Avisos">{avisos.map((a) => <RenglonAviso key={a.id} aviso={a} mesero={mesero} onCobrar={abrirCobro} onError={setError} conMesa={false} />)}</ul>}
        <div className="mx-auto grid max-w-[680px] gap-8 px-5 pt-4">
          <Falla>{error}</Falla>
          {!c ? <p className="text-lg">Está libre. Ábrela cuando se sienten, para que puedan pedir desde su celular.</p> : (
            <>
              <p className="text-lg">
                {c.comensales.length ? `${c.comensales.map((p) => p.nombre).join(", ")}. ` : "Nadie ha entrado con su celular. "}
                <span className="text-suave">{c.minutos < 1 ? "Recién abierta" : `Abierta ${hace(c.minutos)}`}.</span>
                {c.reservacion && <span className="block text-suave">Reservación {c.reservacion.folio} a nombre de {c.reservacion.nombre}.</span>}
              </p>
              {c.pedidos.length ? (
                <ul aria-label="Pedidos" className="grid gap-7">
                  {c.pedidos.toReversed().map((p) => <Pedido key={p.id} pedido={p} cuenta={c} mesero={mesero} onError={setError} />)}
                </ul>
              ) : <p className="text-lg">Todavía no piden nada.</p>}
              {c.total > 0 && (
                <section aria-label="Total de la cuenta" className="grid gap-1.5 text-lg">
                  <Fila nombre="Consumo" valor={pesos(c.total)} />
                  {c.anticipo > 0 && <Fila nombre="Anticipo de la reservación" valor={`−${pesos(c.anticipo)}`} />}
                  {c.cobros.map((x) => (
                    <div key={x.id}>
                      <Fila nombre={`Cobrado ${x.forma === "efectivo" ? "en efectivo" : "con tarjeta"}${quien(c, x.comensal)}`} valor={`−${pesos(x.importe)}`} />
                      {estado.yo.encargado && <button type="button" onClick={() => { setAnular(x.id); setHoja("anular"); }} className={`${ACCION} text-base`}>Anular este cobro</button>}
                    </div>
                  ))}
                  <p className="mt-1.5 flex items-baseline justify-between gap-4 text-[1.875rem] leading-tight font-bold"><span>{c.saldo > 0 ? "Falta cobrar" : "Todo pagado"}</span><span className="tabular-nums">{pesos(c.saldo)}</span></p>
                  {!cobra && c.saldo > 0 && <p className="text-suave">Se paga en caja.</p>}
                </section>
              )}
              <div className="flex flex-wrap gap-x-8">
                <button type="button" onClick={() => setHoja("cambiar")} className={ACCION}>Cambiar de mesa</button>
                {(c.saldo > 0 && estado.yo.encargado) && <button type="button" onClick={() => setHoja("cerrar")} className={ACCION}>Cerrar sin cobrar</button>}
              </div>
            </>
          )}
        </div>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-9 flex">
        {!c ? (
          // Con el aviso a la vista, su propio botón ya abre la mesa.
          <Boton barra disabled={mesero.ocupado} onClick={async () => { const r = await mesero.ejecutar("abrir_mesa", { p_mesa: m.id }); setError(r.ok ? "" : r.mensaje); }}>Abrir mesa {m.numero}</Boton>
        ) : (
          <>
            {/* En rojo va lo que sigue: recién abierta, tomar el pedido; con saldo, cobrar; ya pagada, cerrar. */}
            <Boton barra tono={c.total > 0 && (cobra || c.saldo <= 0) ? "oscuro" : "acento"} onClick={() => setHoja("agregar")} className={c.total > 0 && (cobra || c.saldo <= 0) ? "w-auto!" : ""}>Agregar</Boton>
            {c.saldo > 0 ? cobra && <Boton barra onClick={() => abrirCobro()} className="flex-1"><span>Cobrar</span><span className="tabular-nums">{pesos(c.saldo)}</span></Boton>
              : <Boton barra tono={c.total > 0 ? "acento" : "oscuro"} onClick={() => setHoja("cerrar")} className={c.total > 0 ? "flex-1" : "w-auto! whitespace-nowrap"}>Cerrar mesa</Boton>}
          </>
        )}
      </div>

      {c && (
        <>
          <HojaCobrar key={`cobrar-${vez}`} {...comun} abierta={hoja === "cobrar"} cuenta={c} aviso={cobro && estado.avisos.find((a) => a.id === cobro.id)} onCobrado={cerrar} />
          <HojaAgregar {...comun} abierta={hoja === "agregar"} cuenta={c} productos={productos} />
          <HojaCambiar {...comun} abierta={hoja === "cambiar"} cuenta={c} mesas={estado.mesas} onIr={onIr} />
          <HojaCerrar {...comun} abierta={hoja === "cerrar"} cuenta={c} onCerrada={onVolver} />
          <HojaAnular {...comun} abierta={hoja === "anular"} cobro={c.cobros.find((x) => x.id === anular)} />
        </>
      )}
    </>
  );
}

const quien = (c: CuentaMesa, id: string | null) => {
  const nombre = c.comensales.find((p) => p.id === id)?.nombre;
  return nombre ? ` a ${nombre}` : "";
};
const Fila = ({ nombre, valor }: { nombre: string; valor: string }) => <p className="flex justify-between gap-4"><span>{nombre}</span><span className="tabular-nums">{valor}</span></p>;

function Pedido({ pedido: p, cuenta, mesero, onError }: { pedido: PedidoMesa; cuenta: CuentaMesa; mesero: Mesero; onError: (m: string) => void }) {
  const abierto = p.estado !== "entregado" && p.estado !== "cancelado";
  const nombre = cuenta.comensales.find((x) => x.id === p.comensal)?.nombre ?? "Para la mesa";
  return (
    <li data-pedido={p.folio}>
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-2xl leading-tight font-bold break-words">{nombre}</h2>
          <p className={p.estado === "listo" ? "font-bold text-acento" : "text-suave"}>{ESTADOS[p.estado]}{abierto && `, ${hace(p.minutos)}`}</p>
        </div>
        {abierto ? (
          <button type="button" disabled={mesero.ocupado} aria-label={`Servido: pedido ${p.folio}`} onClick={async () => { const r = await mesero.ejecutar("entregar_pedido", { p_pedido: p.id }); onError(r.ok ? "" : r.mensaje); }} className={`${ACCION} shrink-0 text-lg`}>Servido</button>
        ) : <span className={`font-bold tabular-nums ${p.estado === "cancelado" ? "line-through" : ""}`}>{pesos(sumar(p.partidas.map((x) => x.importe)))}</span>}
      </div>
      <ul className={`mt-2 grid gap-1.5 leading-snug ${p.estado === "cancelado" ? "text-suave line-through" : ""}`}>
        {p.partidas.map((x, i) => (
          <li key={i} className="flex justify-between gap-4">
            <span className="min-w-0 break-words">{x.cantidad > 1 && `${x.cantidad} x `}{x.nombre}{x.compartida && p.comensal && " para compartir"}{x.notas && <span className="block font-semibold">{x.notas}</span>}</span>
            <span className="tabular-nums">{pesos(x.importe)}</span>
          </li>
        ))}
      </ul>
    </li>
  );
}
