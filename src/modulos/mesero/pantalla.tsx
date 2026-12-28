"use client";

import { useState, useSyncExternalStore } from "react";
import { pesos } from "@/lib/formato";
import { useAlertas } from "@/modulos/personal/sonido";
import { Falla } from "@/ui/hoja";
import { salirMesero } from "./acciones";
import { hace, platillos, RenglonAviso } from "./avisos";
import { type Aviso, type EstadoMesero, type MesaMesero, meToca, porLlevar } from "./datos";
import { DetalleMesa } from "./detalle";
import { HojaCobrar, HojaOpciones, HojaAsignar, type ProductoMesero } from "./hojas";
import { useMesero } from "./usar-mesero";

/** La mesa abierta va en la dirección (#mesa-5), para que Atrás regrese a la lista. */
const oyentes = new Set<() => void>();
const leer = () => Number(/^#mesa-(\d+)$/.exec(location.hash)?.[1] ?? 0);
const suscribir = (f: () => void) => {
  oyentes.add(f);
  addEventListener("popstate", f);
  return () => {
    oyentes.delete(f);
    removeEventListener("popstate", f);
  };
};
function irA(numero: number) {
  history.pushState(null, "", numero ? `#mesa-${numero}` : location.pathname);
  oyentes.forEach((f) => f());
  scrollTo({ top: 0, behavior: "instant" });
}

type Props = { inicial: EstadoMesero | null; productos: ProductoMesero[]; onSalir: (motivo?: string) => void };

export function Pantalla({ inicial, productos, onSalir }: Props) {
  const mesero = useMesero(inicial, onSalir);
  const { estado } = mesero;
  const suenan = estado ? [
    ...estado.avisos.filter((a) => a.estado === "pendiente" && meToca(a, estado.mesas)).map((a) => String(a.id)),
    ...porLlevar(estado.mesas).map(({ p }) => p.id),
  ] : [];
  useAlertas("mesero", "Mesas", suenan);
  const numero = useSyncExternalStore(suscribir, leer, () => 0);
  const [hoja, setHoja] = useState<"opciones" | "asignar" | "cobrar">();
  const [cobro, setCobro] = useState<Aviso>();
  const [error, setError] = useState("");
  const [todas, setTodas] = useState(false);
  const cerrar = () => setHoja(undefined);

  async function salir() {
    await salirMesero().catch(() => {});
    history.replaceState(null, "", location.pathname);
    onSalir();
  }

  if (!estado) {
    return (
      <main role="status" className="mx-auto grid min-h-svh max-w-md content-center justify-items-start gap-5 px-5">
        <h1 className="titulo-2">Mesas</h1>
        <p className="text-lg">{mesero.falla?.mensaje ?? (mesero.sinConexion ? "Sin conexión. Seguimos intentando." : "Abriendo tus mesas")}</p>
        {(mesero.falla || mesero.sinConexion) && <button type="button" onClick={salir} className="min-h-11 underline underline-offset-5">Entrar con otra cuenta</button>}
      </main>
    );
  }

  const mesa = estado.mesas.find((m) => m.numero === numero);
  const cobrar = (a: Aviso) => {
    setError("");
    setCobro(a);
    setHoja("cobrar");
  };
  const cuentaDelCobro = cobro && estado.mesas.find((m) => m.cuenta?.id === cobro.cuenta)?.cuenta;
  const conMesas = estado.mesas.some((m) => m.mia);
  const visibles = conMesas && !todas ? estado.mesas.filter((m) => m.mia) : estado.mesas;
  const mios = estado.avisos.filter((a) => meToca(a, estado.mesas)).toSorted((a, b) => Number(b.estado === "pendiente") - Number(a.estado === "pendiente") || b.segundos - a.segundos);
  const ajenos = estado.avisos.filter((a) => !mios.includes(a));
  const listos = porLlevar(estado.mesas);

  return (
    <>
      {mesero.sinConexion && <p role="alert" className="fixed inset-x-3 top-3 z-20 rounded-xl bg-error px-4 py-3 text-center font-semibold text-white">Sin conexión. No estás recibiendo avisos.</p>}
      {mesa ? (
        <DetalleMesa key={mesa.id} mesa={mesa} estado={estado} mesero={mesero} productos={productos} onVolver={() => irA(0)} onIr={irA} />
      ) : (
        <main className="mx-auto grid max-w-[880px] gap-9 px-5 pb-12">
          <header className="flex items-center justify-between gap-4 pt-4">
            <h1 className="font-titulo text-[2.25rem] leading-tight">Mesas</h1>
            <button type="button" onClick={() => setHoja("opciones")} className="min-h-11 min-w-0 truncate font-semibold underline underline-offset-5">{estado.yo.nombre}</button>
          </header>

          <section aria-label="Avisos" className="-mt-4 grid gap-3">
            <Falla>{error}</Falla>
            {mios.length + listos.length === 0 && <p className="text-lg text-suave">Nadie te necesita por ahora.</p>}
            <ul className="grid gap-3 empty:hidden" aria-live="polite">
              {mios.map((a) => <RenglonAviso key={a.id} aviso={a} mesero={mesero} onCobrar={cobrar} onError={setError} />)}
              {listos.map(({ m, p }) => (
                <li key={p.id} data-aviso="listo" className="flex items-center gap-4 rounded-2xl bg-white p-4 shadow-suave">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-baseline gap-x-3"><span className="font-titulo text-2xl leading-tight">Mesa {m.numero}</span><span className="text-suave">{hace(p.minutos)}</span></p>
                    <p className="mt-0.5 leading-snug">Listo para llevar: {platillos(p)}.</p>
                  </div>
                  <button type="button" disabled={mesero.ocupado} onClick={async () => { const r = await mesero.ejecutar("entregar_pedido", { p_pedido: p.id }); setError(r.ok ? "" : r.mensaje); }} aria-label={`Servido, mesa ${m.numero}`} className="min-h-13 shrink-0 rounded-lg bg-acento px-5 font-bold text-sobre-acento disabled:opacity-60">Servido</button>
                </li>
              ))}
            </ul>
            {ajenos.length > 0 && <p className="text-suave">{ajenos.length === 1 ? "Otro aviso lo atiende" : `Otros ${ajenos.length} avisos los atiende`} el resto del equipo.</p>}
          </section>

          <section aria-label="Todas las mesas" className="grid gap-4">
            {conMesas && (
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-niebla p-1 sm:w-80">
                {[false, true].map((t) => <button key={String(t)} type="button" aria-pressed={todas === t} onClick={() => setTodas(t)} className={`min-h-11 rounded-lg font-semibold ${todas === t ? "bg-white shadow-suave" : "text-suave"}`}>{t ? "Todas" : "Mis mesas"}</button>)}
              </div>
            )}
            <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-6">
              {visibles.map((m) => <li key={m.id}><Ficha mesa={m} llama={estado.avisos.some((a) => a.mesa_id === m.id && a.estado === "pendiente")} onAbrir={() => irA(m.numero)} /></li>)}
            </ul>
            {!estado.mesas.length && <p className="text-lg">No hay mesas activas. El encargado las agrega.</p>}
          </section>
        </main>
      )}

      {cuentaDelCobro && cobro && (
        <HojaCobrar key={cobro.id} abierta={hoja === "cobrar"} onCerrar={cerrar} mesa={cobro.mesa} cuenta={cuentaDelCobro} mesero={mesero} aviso={estado.avisos.find((a) => a.id === cobro.id)} onCobrado={() => { cerrar(); irA(cobro.mesa); }} />
      )}
      <HojaOpciones abierta={hoja === "opciones"} onCerrar={() => hoja === "opciones" && cerrar()} estado={estado} onAsignar={() => setHoja("asignar")} onSalir={salir} />
      {estado.yo.encargado && <HojaAsignar abierta={hoja === "asignar"} onCerrar={cerrar} estado={estado} mesero={mesero} />}
    </>
  );
}

/** El color dice el estado de un vistazo; el texto, a quien no distingue colores. */
function Ficha({ mesa: m, llama, onAbrir }: { mesa: MesaMesero; llama: boolean; onAbrir: () => void }) {
  const c = m.cuenta;
  const abajo = llama ? "Te llaman" : !c ? "Libre" : c.saldo > 0 ? pesos(c.saldo) : c.total > 0 ? "Pagada" : "Abierta";
  const tono = llama ? "bg-acento text-sobre-acento" : c ? "bg-oscuro text-white" : "bg-niebla text-oscuro";
  return (
    <button type="button" aria-label={`Mesa ${m.numero}, ${abajo}`} onClick={onAbrir} className={`grid min-h-24 w-full content-center justify-items-center gap-1 rounded-2xl px-1 transition-[scale] duration-150 active:scale-[.97] ${tono}`}>
      <span className="font-titulo text-3xl leading-none">{m.numero}</span>
      <span className="max-w-full truncate text-[.9375rem] font-semibold tabular-nums">{abajo}</span>
    </button>
  );
}
