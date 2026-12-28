"use client";

import { useEffect, useRef, useState } from "react";
import { cambiarSonido, useAlertas, useSuena } from "@/modulos/personal/sonido";
import { usePantalla } from "@/modulos/personal/usar-pantalla";
import { hacer, salirCocina } from "./acciones";
import { Comanda } from "./comanda";
import { type EstadoCocina, type PartidaCocina, type PedidoCocina, type PlatilloCocina, quien, titulo } from "./datos";
import { HojaAgotar, HojaPedido } from "./hojas";

type Paso = PedidoCocina["estado"] | "entregado" | "cancelado";
type Aviso = { texto: string; deshacer?: () => void };

const QUEDO: Record<Paso, string> = { recibido: "volvió a nuevos", en_cocina: "en preparación", listo: "listo", entregado: "entregado", cancelado: "cancelado" };
/** Al avanzar, otro botón queda bajo el dedo: un segundo toque inmediato no cuenta. */
const DOBLE_TOQUE = 500;
const CLARO = "min-h-13 rounded-xl bg-white px-3 font-semibold shadow-suave sm:px-5";

const conPedido = (e: EstadoCocina, id: string, cambio: (p: PedidoCocina) => PedidoCocina) => ({ ...e, pedidos: e.pedidos.map((p) => (p.id === id ? cambio(p) : p)) });

export function Pantalla({ inicial, onSalir }: { inicial: EstadoCocina | null; onSalir: (motivo?: string) => void }) {
  const { estado, mandar, falla, sinConexion } = usePantalla({ zona: "cocina", inicial, alSalir: onSalir, enFila: true });
  const [abierto, setAbierto] = useState("");
  const [agotar, setAgotar] = useState(false);
  const [aviso, setAviso] = useState<Aviso>();
  const [fallaMenu, setFallaMenu] = useState("");
  const ultimo = useRef(-Infinity);
  const suena = useSuena("cocina");
  const sonaba = useRef<boolean>(undefined);
  useAlertas("cocina", "Cocina", estado?.pedidos.filter((p) => p.estado === "recibido").map((p) => p.id) ?? []);

  useEffect(() => {
    if (!aviso) return;
    const reloj = setTimeout(() => setAviso(undefined), 10_000);
    return () => clearTimeout(reloj);
  }, [aviso]);

  async function salir() {
    await salirCocina().catch(() => {});
    onSalir();
  }

  if (!estado) {
    return (
      <main role="status" className="mx-auto grid min-h-svh max-w-md content-center justify-items-start gap-5 px-5">
        <h1 className="titulo-2">Cocina</h1>
        <p className="text-lg">{falla?.mensaje ?? (sinConexion ? "Sin conexión. Seguimos intentando." : "Abriendo los pedidos")}</p>
        {(falla || sinConexion) && <button type="button" onClick={salir} className="min-h-11 underline underline-offset-5">Entrar con otra cuenta</button>}
      </main>
    );
  }

  async function mover(p: PedidoCocina, de: Paso, a: Paso, deshace = false) {
    setAbierto("");
    const nombre = p.entrega === "mesa" ? titulo(p) : `${titulo(p)}, ${quien(p)}`;
    setAviso({ texto: `${nombre}: ${QUEDO[a]}.`, deshacer: deshace || a === "cancelado" ? undefined : () => void mover(p, a, de, true) });
    const r = await mandar(
      () => hacer("cocina_avanzar", { p_pedido: p.id, p_de: de, p_a: a }),
      (e) => (a === "entregado" || a === "cancelado" ? { ...e, pedidos: e.pedidos.filter((x) => x.id !== p.id) } : conPedido(e, p.id, (x) => ({ ...x, estado: a }))),
    );
    if (!r.ok) setAviso({ texto: r.mensaje });
  }
  function avanzar(p: PedidoCocina, a: Paso, cuando: number) {
    if (cuando - ultimo.current < DOBLE_TOQUE) return;
    ultimo.current = cuando;
    void mover(p, p.estado, a);
  }
  async function tachar(p: PedidoCocina, x: PartidaCocina) {
    const hecha = !x.hecha;
    const r = await mandar(
      () => hacer("cocina_tachar", { p_partida: x.id, p_hecha: hecha }),
      (e) => conPedido(e, p.id, (y) => ({ ...y, partidas: y.partidas.map((z) => (z.id === x.id ? { ...z, hecha } : z)) })),
    );
    if (!r.ok) setAviso({ texto: r.mensaje });
  }
  async function cambiarPlatillo(p: PlatilloCocina) {
    const disponible = !p.disponible;
    const r = await mandar(
      () => hacer("cocina_disponible", { p_platillo: p.id, p_disponible: disponible }),
      (e) => ({ ...e, platillos: e.platillos.map((x) => (x.id === p.id ? { ...x, disponible } : x)) }),
    );
    setFallaMenu(r.ok ? "" : `${p.nombre}: ${r.mensaje}`);
  }

  const activos = estado.pedidos.filter((p) => p.estado !== "listo");
  const listos = estado.pedidos.filter((p) => p.estado === "listo");
  const agotados = estado.platillos.filter((p) => !p.disponible).length;

  return (
    <div className="flex min-h-svh flex-col bg-[#e9e6df]">
      {sinConexion && <p role="alert" className="sticky top-0 z-20 bg-error px-4 py-3 text-center text-lg font-semibold text-white">Sin conexión. No están llegando pedidos nuevos.</p>}
      <main className="flex-1 px-4 pb-8 md:px-7">
        <header className="flex flex-wrap items-center justify-between gap-3 py-4">
          <h1 className="font-titulo text-[2.5rem] leading-tight">Cocina</h1>
          <button type="button" onClick={salir} className="min-h-13 px-2 underline underline-offset-5 sm:ml-auto">Salir</button>
          <div className="grid w-full grid-cols-2 gap-3 sm:flex sm:w-auto">
            <button type="button" onClick={() => { setFallaMenu(""); setAgotar(true); }} className={CLARO}>Se acabó algo{agotados > 0 && ` (${agotados})`}</button>
            <button
              type="button" onPointerDown={() => { sonaba.current = suena; }}
              onClick={() => { cambiarSonido("cocina", !(sonaba.current ?? suena)); sonaba.current = undefined; }}
              className={suena ? CLARO : "min-h-13 rounded-xl bg-error px-3 font-semibold text-white sm:px-5"}
            >{suena ? "Sonido activado" : "Activar sonido"}</button>
          </div>
        </header>
        {activos.length === 0 && <p className="py-[18svh] text-center font-titulo text-3xl text-balance">No hay pedidos por preparar</p>}
        <ul aria-label="Pedidos por preparar" className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,17.5rem),1fr))] items-start gap-4 empty:hidden">
          {activos.map((p) => (
            <Comanda key={p.id} pedido={p} onAbrir={() => setAbierto(p.id)} onTachar={(x) => void tachar(p, x)} onAvanzar={(cuando) => avanzar(p, p.estado === "recibido" ? "en_cocina" : "listo", cuando)} />
          ))}
        </ul>
      </main>

      <div className="sticky bottom-0 z-10">
        <div aria-live="polite">
          {aviso && (
            <div className="mx-auto mb-3 flex w-[calc(100%-2rem)] max-w-xl items-center justify-between gap-4 rounded-xl bg-white py-2 pr-2 pl-5 shadow-profunda">
              <p className="min-w-0 py-2 text-lg leading-snug font-semibold">{aviso.texto}</p>
              {aviso.deshacer && <button type="button" onClick={aviso.deshacer} className="min-h-12 shrink-0 rounded-lg bg-niebla px-5 font-bold">Deshacer</button>}
            </div>
          )}
        </div>
        {listos.length > 0 && (
          <section aria-label="Listos" className="flex items-center gap-5 bg-oscuro pt-3 pb-[max(12px,env(safe-area-inset-bottom))] pl-4 text-white md:gap-8 md:pl-7">
            <h2 className="font-titulo text-2xl md:text-3xl">Listos</h2>
            <ul className="flex min-w-0 flex-1 gap-3 overflow-x-auto p-1 pr-4">
              {listos.map((p) => (
                <li key={p.id} data-listo={p.folio} className="flex shrink-0 items-center gap-2 rounded-xl bg-white/10 p-1.5">
                  <button type="button" onClick={() => setAbierto(p.id)} aria-label={`Ver pedido, ${titulo(p)}, ${quien(p)}`} className="min-h-13 px-3 text-left leading-snug">
                    <span className="block text-lg font-bold">{titulo(p)}</span>
                    <span className="block text-white/80">{p.con_mesero ? (p.atienden.length ? `Avisamos a ${p.atienden.join(" y ")}` : "Avisamos a los meseros") : quien(p)}</span>
                  </button>
                  {!p.con_mesero && <button type="button" onClick={(e) => avanzar(p, "entregado", e.timeStamp)} aria-label={`Entregado, ${titulo(p)}, ${quien(p)}`} className="min-h-13 rounded-lg bg-white px-5 font-bold text-oscuro">Entregado</button>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <HojaPedido key={abierto} pedido={estado.pedidos.find((p) => p.id === abierto)} encargado={estado.yo.encargado} onCerrar={() => setAbierto("")} onMover={(p, a) => void mover(p, p.estado, a)} />
      <HojaAgotar falla={fallaMenu} abierta={agotar} estado={estado} onCerrar={() => setAgotar(false)} onCambiar={(p) => void cambiarPlatillo(p)} />
    </div>
  );
}
