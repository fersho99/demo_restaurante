import { pesos } from "@/lib/formato";
import type { EstadoPedido, TipoEntrega } from "./datos";

export type PedidoGuardado = {
  folio: number;
  estado: EstadoPedido;
  tipo_entrega: TipoEntrega;
  mesa: number | null;
  /** Falta en bases sin la migración de pago. */
  pago?: "al_recibir" | "simulado" | "pagado";
  subtotal: number;
  costo_envio: number;
  total: number;
  partidas: { nombre: string; cantidad: number; importe: number; notas: string | null }[];
};

export const entrega = (p: Pick<PedidoGuardado, "tipo_entrega" | "mesa">) =>
  p.tipo_entrega === "mesa" ? `Mesa ${p.mesa}` : p.tipo_entrega === "recoger" ? "Para recoger" : "A domicilio";

export const textoPago = (p: Pick<PedidoGuardado, "pago">) =>
  p.pago === "simulado" ? "Pagado con tarjeta (pago simulado)" : p.pago === "pagado" ? "Pagado con tarjeta" : null;

export function mensajeWhatsApp(p: PedidoGuardado, negocio: string) {
  return [
    `Hola, ${negocio}. Este es mi pedido ${p.folio}.`,
    entrega(p),
    "",
    ...p.partidas.map((x) => `${x.cantidad} x ${x.nombre}: ${pesos(x.importe)}${x.notas ? `\n   Nota: ${x.notas}` : ""}`),
    "",
    ...(p.costo_envio ? [`Envío: ${pesos(p.costo_envio)}`] : []),
    `Total: ${pesos(p.total)}`,
    ...(textoPago(p) ? [textoPago(p)] : []),
  ].join("\n");
}
