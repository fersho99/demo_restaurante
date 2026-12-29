import type { ReactNode } from "react";
import { pesos, sumar } from "@/lib/formato";
import type { Motivo } from "@/modulos/mesa/datos";
import { ACCION } from "@/ui/boton";
import type { Aviso, PedidoMesa } from "./datos";
import type { Mesero } from "./usar-mesero";

const PIDEN: Record<Motivo, [string, string]> = {
  atencion: ["te llama", "Quieren que vayas."],
  cubiertos: ["pide algo", "Necesitan cubiertos o servilletas."],
  problema: ["tiene un problema", "Algo salió mal con su pedido."],
};

export const hace = (minutos: number) => (minutos < 1 ? "ahora" : minutos < 60 ? `hace ${minutos} min` : `hace ${Math.floor(minutos / 60)} h ${minutos % 60} min`);
export const platillos = (p: PedidoMesa) => p.partidas.map((x) => (x.cantidad > 1 ? `${x.cantidad} x ${x.nombre}` : x.nombre)).join(", ");

function textoDe(a: Aviso) {
  if (a.tipo === "abrir") return "Llegaron clientes.";
  if (a.tipo === "ayuda") return PIDEN[a.motivo!][1];
  const paga = `${a.quien ?? "Alguien"} paga ${pesos(a.importe!)}`;
  if (a.forma === "tarjeta") return `${paga} con tarjeta. Lleva la terminal.`;
  if (!a.paga_con) return `${paga} en efectivo.`;
  const cambio = sumar([a.paga_con, -a.importe!]);
  return `${paga} en efectivo, con ${pesos(a.paga_con)}. ${cambio ? `Lleva ${pesos(cambio)} de cambio.` : "Es exacto."}`;
}
const titulo = (a: Aviso) => `La mesa ${a.mesa} ${a.tipo === "abrir" ? "acaba de llegar" : a.tipo === "cobro" ? "quiere pagar" : PIDEN[a.motivo!][0]}`;

type Franja = { tipo: string; urge: boolean; breve?: boolean; titulo?: string; hora: string; children: ReactNode; accion: ReactNode; extra?: ReactNode };

/** De orilla a orilla. Rojo: nadie ha contestado. Oscuro: ya vas o hay algo que llevar. Solo el primero va grande, para no empujar las mesas. */
export function Franja({ tipo, urge, breve = false, titulo, hora, children, accion, extra }: Franja) {
  return (
    <li data-aviso={tipo} className={urge ? "bg-acento text-sobre-acento" : "bg-oscuro text-white"}>
      <div className={`mx-auto max-w-[1120px] px-5 md:px-10 ${breve ? "py-2.5" : "py-4.5"}`}>
        {!breve && <p>{hora}</p>}
        {titulo && <p className={`font-bold tracking-[-.02em] ${breve ? "text-2xl leading-tight" : "mt-1 text-[2.375rem] leading-[1.02] text-balance"}`}>{titulo}</p>}
        <div className={`flex justify-between gap-5 ${breve ? "items-center" : "mt-1.5 items-end"}`}>
          <div className={`min-w-0 leading-snug ${breve ? "" : "pb-2.5 text-[1.1875rem]"}`}>{children}{breve && <span className="block opacity-85">{hora}</span>}</div>
          {accion}
        </div>
        {extra}
      </div>
    </li>
  );
}
/** Más grande que un enlace: se toca caminando. */
export const TOCAR = `${ACCION} -mr-5 min-h-14 shrink-0 px-5 text-[1.375rem] md:-mr-10 md:px-10`;

/** Un aviso, con lo único que toca hacer ahora. */
export function RenglonAviso({ aviso: a, mesero, onCobrar, onError, conMesa = true, breve }: { aviso: Aviso; mesero: Mesero; onCobrar: (a: Aviso) => void; onError: (m: string) => void; conMesa?: boolean; breve?: boolean }) {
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
    <Franja
      tipo={a.tipo} urge={nuevo} breve={breve} titulo={conMesa ? titulo(a) : undefined} hora={hace(Math.floor(a.segundos / 60))}
      accion={<button type="button" disabled={mesero.ocupado} onClick={tocar} aria-label={conMesa ? `${texto}, mesa ${a.mesa}` : undefined} className={TOCAR}>{texto}</button>}
      extra={a.tipo === "abrir" && <button type="button" disabled={mesero.ocupado} onClick={() => hacer("cancelada")} className={ACCION}>No hay nadie en la mesa</button>}
    >
      {textoDe(a)}
      {!nuevo && <span className="block font-bold">{a.atiendo_yo ? "Vas en camino" : `Va ${a.atiende ?? "alguien más"}`}</span>}
    </Franja>
  );
}
