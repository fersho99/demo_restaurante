import { z } from "zod";
import type { EstadoPedido } from "@/modulos/pedido/datos";
import { crearFallo, type Resultado } from "@/modulos/personal/resultado";

export type PartidaCocina = { id: number; nombre: string; cantidad: number; notas: string | null; compartida: boolean; hecha: boolean };
export type PedidoCocina = {
  id: string; folio: number; estado: "recibido" | "en_cocina" | "listo"; entrega: "mesa" | "recoger" | "domicilio"; mesa: number | null;
  nombre: string | null; notas: string | null; con_mesero: boolean; minutos: number; atienden: string[]; partidas: PartidaCocina[];
  /** Solo le llega al encargado. */
  contacto: { telefono: string | null; direccion: string | null; total: number; pago: string } | null;
};
export type PlatilloCocina = { id: string; nombre: string; categoria: string; disponible: boolean };
export type EstadoCocina = { yo: { nombre: string; encargado: boolean }; pedidos: PedidoCocina[]; platillos: PlatilloCocina[] };

/** Desde aquí el tiempo se resalta. */
export const DEMORA = 15;

const paso = z.enum(["recibido", "en_cocina", "listo", "entregado", "cancelado"] satisfies EstadoPedido[]);
export const esquemas = {
  cocina_avanzar: z.object({ p_pedido: z.uuid(), p_de: paso, p_a: paso }),
  cocina_tachar: z.object({ p_partida: z.number().int().positive(), p_hecha: z.boolean() }),
  cocina_disponible: z.object({ p_platillo: z.uuid(), p_disponible: z.boolean() }),
};
export type Funcion = keyof typeof esquemas;
export type Datos<F extends Funcion> = z.input<(typeof esquemas)[F]>;
export type ResultadoCocina = Resultado<EstadoCocina>;

export const falloCocina = crearFallo({
  pedido_cambio: "Alguien más ya movió ese pedido. Revisa cómo quedó.",
  pedido_invalido: "Ese pedido ya no existe.",
  cuenta_cerrada: "La cuenta de esa mesa ya se cobró y se cerró.",
  lo_lleva_mesero: "Ese pedido lo entrega el mesero desde su pantalla.",
  platillo_no_existe: "Ese platillo ya no está en el menú.",
});

export const titulo = (p: PedidoCocina) => (p.entrega === "mesa" ? `Mesa ${p.mesa ?? ""}`.trim() : p.entrega === "recoger" ? "Para llevar" : "A domicilio");
/** Quién pidió. En lo que no es de una mesa, el número es lo que dice el cliente al recoger. */
export const quien = (p: PedidoCocina) =>
  p.entrega === "mesa" ? (p.nombre ?? "Lo agregó el mesero") : [p.nombre, `pedido ${p.folio}`].filter(Boolean).join(", ");
export const espera = (min: number) => (min < 1 ? "Ahora" : min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`);
