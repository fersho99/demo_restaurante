"use client";

import { useState, useSyncExternalStore } from "react";
import { useAlertas } from "@/modulos/personal/sonido";
import { ACCION } from "@/ui/boton";
import { Falla } from "@/ui/hoja";
import { salirMesero } from "./acciones";
import { Franja, hace, platillos, RenglonAviso, TOCAR } from "./avisos";
import { type Aviso, type EstadoMesero, meToca, porLlevar } from "./datos";
import { DetalleMesa } from "./detalle";
import { HojaCobrar, HojaOpciones, HojaAsignar, type ProductoMesero } from "./hojas";
import { Plano } from "./plano";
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
        {(mesero.falla || mesero.sinConexion) && <button type="button" onClick={salir} className={ACCION}>Entrar con otra cuenta</button>}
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
      {mesero.sinConexion && <p role="alert" className="sticky top-0 z-20 bg-error px-5 py-3 text-center text-lg font-bold text-white">Sin conexión. No estás recibiendo avisos.</p>}
      {mesa ? (
        <DetalleMesa key={mesa.id} mesa={mesa} estado={estado} mesero={mesero} productos={productos} onVolver={() => irA(0)} onIr={irA} />
      ) : (
        <main className="pb-12">
          <header className="mx-auto flex max-w-[1120px] items-center justify-between gap-4 px-5 py-2 md:px-10">
            <h1 className="text-lg font-bold">Mesas</h1>
            <button type="button" onClick={() => setHoja("opciones")} className={`${ACCION} min-w-0`}><span className="truncate">{estado.yo.nombre}</span></button>
          </header>

          <section aria-label="Avisos">
            <ul className="empty:hidden" aria-live="polite">
              {mios.map((a, i) => <RenglonAviso key={a.id} breve={i > 0} aviso={a} mesero={mesero} onCobrar={cobrar} onError={setError} />)}
              {listos.map(({ m, p }, i) => (
                <Franja
                  key={p.id} tipo="listo" urge={false} breve={mios.length + i > 0} titulo={`Lleva a la mesa ${m.numero}`} hora={hace(p.minutos)}
                  accion={<button type="button" disabled={mesero.ocupado} onClick={async () => { const r = await mesero.ejecutar("entregar_pedido", { p_pedido: p.id }); setError(r.ok ? "" : r.mensaje); }} aria-label={`Servido, mesa ${m.numero}`} className={TOCAR}>Servido</button>}
                >
                  Listo para llevar: {platillos(p)}.
                </Franja>
              ))}
            </ul>
            <div className="mx-auto grid max-w-[1120px] gap-1 px-5 pt-3 empty:hidden md:px-10">
              <Falla>{error}</Falla>
              {mios.length + listos.length === 0 && <p className="text-[2.375rem] leading-[1.02] font-bold tracking-[-.02em]">Nadie te necesita por ahora</p>}
              {ajenos.length > 0 && <p className="text-suave">{ajenos.length === 1 ? "Otro aviso lo atiende" : `Otros ${ajenos.length} avisos los atiende`} el resto del equipo.</p>}
            </div>
          </section>

          <div className="mx-auto grid max-w-[1120px] gap-8 px-5 pt-5 md:px-10">
            {conMesas && (
              <div className="-mb-4 flex gap-6">
                {[false, true].map((t) => <button key={String(t)} type="button" aria-pressed={todas === t} onClick={() => setTodas(t)} className={`min-h-11 ${todas === t ? "font-bold" : "text-suave underline underline-offset-5"}`}>{t ? "Todas" : "Mis mesas"}</button>)}
              </div>
            )}
            <Plano mesas={visibles} llaman={new Set(estado.avisos.filter((a) => a.estado === "pendiente").map((a) => a.mesa_id))} onAbrir={irA} />
            {!estado.mesas.length && <p className="text-lg">No hay mesas activas. El dueño las agrega en su panel.</p>}
          </div>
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
