import { pesos, sumar } from "@/lib/formato";
import type { Motivo } from "@/modulos/mesa/datos";
import type { Aviso, PedidoMesa } from "./datos";
import type { Mesero } from "./usar-mesero";

const PIDEN: Record<Motivo, string> = { atencion: "Quieren que vayas.", cubiertos: "Necesitan cubiertos o servilletas.", problema: "Algo salió mal con su pedido." };

export const hace = (minutos: number) => (minutos < 1 ? "ahora" : minutos < 60 ? `hace ${minutos} min` : `hace ${Math.floor(minutos / 60)} h ${minutos % 60} min`);
export const platillos = (p: PedidoMesa) => p.partidas.map((x) => (x.cantidad > 1 ? `${x.cantidad} x ${x.nombre}` : x.nombre)).join(", ");

function textoDe(a: Aviso) {
  if (a.tipo === "abrir") return "Llegaron clientes.";
  if (a.tipo === "ayuda") return PIDEN[a.motivo!];
  const paga = `${a.quien ?? "Alguien"} paga ${pesos(a.importe!)}`;
  if (a.forma === "tarjeta") return `${paga} con tarjeta. Lleva la terminal.`;
  if (!a.paga_con) return `${paga} en efectivo.`;
  const cambio = sumar([a.paga_con, -a.importe!]);
  return `${paga} en efectivo, con ${pesos(a.paga_con)}. ${cambio ? `Lleva ${pesos(cambio)} de cambio.` : "Es exacto."}`;
}

/** Un aviso, con lo único que toca hacer ahora. */
export function RenglonAviso({ aviso: a, mesero, onCobrar, onError, conMesa = true }: { aviso: Aviso; mesero: Mesero; onCobrar: (a: Aviso) => void; onError: (m: string) => void; conMesa?: boolean }) {
  const nuevo = a.estado === "pendiente";
  async function hacer(accion: "abrir" | "en_camino" | "atendida" | "cancelada") {
    const r = await (accion === "abrir" ? mesero.ejecutar("abrir_mesa", { p_mesa: a.mesa_id }) : mesero.ejecutar("atender_solicitud", { p_solicitud: a.id, p_estado: accion }));
    onError(r.ok ? "" : r.mensaje);
  }
  const [texto, tocar] =
    a.tipo === "abrir" ? ["Abrir mesa", () => hacer("abrir")] as const
    : nuevo ? ["Voy", () => hacer("en_camino")] as const
    : a.tipo === "ayuda" ? ["Listo", () => hacer("atendida")] as const
    : ["Cobrar", () => onCobrar(a)] as const;
  return (
    <li data-aviso={a.tipo} className={`rounded-2xl p-4 ${nuevo ? "bg-oscuro text-white" : "bg-white shadow-suave"}`}>
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-baseline gap-x-3">
            {conMesa && <span className="font-titulo text-2xl leading-tight">Mesa {a.mesa}</span>}
            <span className={nuevo ? "text-white/80" : "text-suave"}>{hace(Math.floor(a.segundos / 60))}</span>
          </p>
          <p className="mt-0.5 leading-snug">{textoDe(a)}</p>
          {!nuevo && <p className="mt-0.5 font-semibold text-acento-fuerte">{a.atiendo_yo ? "Vas en camino" : `Va ${a.atiende ?? "alguien más"}`}</p>}
        </div>
        <button type="button" disabled={mesero.ocupado} onClick={tocar} aria-label={conMesa ? `${texto}, mesa ${a.mesa}` : undefined} className={`min-h-13 shrink-0 rounded-lg px-5 font-bold transition-[scale] duration-150 active:scale-[.97] disabled:opacity-60 ${nuevo ? "bg-white text-oscuro" : "bg-acento text-sobre-acento"}`}>{texto}</button>
      </div>
      {a.tipo === "abrir" && <button type="button" disabled={mesero.ocupado} onClick={() => hacer("cancelada")} className="-mb-2 min-h-11 underline underline-offset-5">No hay nadie en la mesa</button>}
    </li>
  );
}
