import { z } from "zod";
import { limpiarLinea, limpiarParrafo } from "@/lib/texto";
import type { EstadoPedido } from "@/modulos/pedido/datos";

export const MOTIVOS = { atencion: "Que venga mi mesero", cubiertos: "Cubiertos o servilletas", problema: "Algo salió mal con mi pedido" } as const;
export type Motivo = keyof typeof MOTIVOS;
export type FormaPago = "efectivo" | "tarjeta";
export type Alcance = "todo" | "mio" | "iguales";
/** `en_camino`: el mesero ya vio el aviso. */
type EstadoAviso = "pendiente" | "en_camino";

export type PartidaCuenta = { nombre: string; cantidad: number; importe: number; notas: string | null; compartida: boolean };
export type PedidoCuenta = { folio: number; estado: EstadoPedido; comensal: string | null; partidas: PartidaCuenta[] };
export type Cobro = { comensal: string | null; estado: EstadoAviso; forma: FormaPago; alcance: Alcance; partes: number | null; importe: number; paga_con: number | null };

/** `en_caja`: aquí los meseros no cobran, se paga en la caja. */
type Base = { mesa: number; en_caja?: boolean; avisos: { tipo: "abrir" | "ayuda"; motivo: Motivo | null; estado: EstadoAviso }[] };
export type Comensal = { id: string; nombre: string };
export type Cuenta = {
  yo: string;
  total: number;
  anticipo: number;
  cobrado: number;
  saldo: number;
  /** Lo que me falta pagar: lo que pedí, mi parte de lo compartido y del anticipo. */
  mio: number;
  /** Lo que se divide en partes iguales: la cuenta menos el anticipo, sin lo que ya se pagó completo antes. */
  repartir?: number;
  reservacion: { folio: number; nombre: string; anticipo: number } | null;
  pedidos: PedidoCuenta[];
  cobros: Cobro[];
};
type Abierta = Base & { fase: "abierta"; cuenta: number; comensales: Comensal[] };
export type EstadoUnido = Abierta & Cuenta;
export type EstadoMesa =
  | (Base & { fase: "por_abrir" })
  | (Abierta & { yo?: undefined })
  | EstadoUnido
  | (Base & { fase: "cerrada"; nombre: string; total: number });

export type Wifi = { red: string; clave: string | null } | null;

export const esCodigo = (t: string) => /^[0-9a-f]{20}$/.test(t);
/** Igual que en la base: se redondea hacia arriba y la última parte ajusta. */
export const parteIgual = (total: number, partes: number) => Math.ceil(Math.round((total * 100 * 1e4) / partes) / 1e4) / 100;

export const esquemaNombre = z.string().max(80).transform(limpiarLinea).pipe(z.string().regex(/\p{L}.*\p{L}/u, "Escribe tu nombre.").max(40, "Máximo 40 caracteres."));
export const esquemaComanda = z.object({
  clave: z.uuid(),
  total: z.number().nonnegative().max(99_999_999),
  partidas: z
    .array(z.object({ id: z.uuid(), cantidad: z.number().int().min(1).max(50), compartida: z.boolean(), notas: z.string().max(400).transform(limpiarParrafo).pipe(z.string().max(200)) }))
    .min(1)
    .max(40),
});
export type DatosComanda = z.input<typeof esquemaComanda>;
export const esquemaReservacion = z.object({
  folio: z.string().trim().regex(/^\d{1,12}$/, "Escribe el número de tu reservación."),
  telefono: z.string().trim().regex(/^\d{4}$/, "Escribe los últimos 4 dígitos."),
});
export const esquemaCobro = z.object({
  forma: z.enum(["efectivo", "tarjeta"], "Elige efectivo o tarjeta."),
  alcance: z.enum(["todo", "mio", "iguales"]),
  partes: z.number().int().min(2).max(30).nullable(),
  pagaCon: z.number("Escribe una cantidad.").positive("Escribe una cantidad.").max(999_999, "Revisa la cantidad.").nullable(),
});
export type DatosCobro = z.input<typeof esquemaCobro>;

export type Fallo = { ok: false; codigo: string; mensaje: string; campos?: Record<string, string> };
/** Cada acción devuelve cómo quedó la mesa, para no esperar a la siguiente consulta. */
export type Resultado = { ok: true; estado?: EstadoMesa } | Fallo;

const MENSAJES: Record<string, string> = {
  mesa_invalida: "Este código ya no sirve. Vuelve a escanear el de tu mesa.",
  cuenta_cerrada: "La cuenta de esta mesa ya se cerró. Si quieren pedir algo más, avisa a tu mesero.",
  no_unido: "Entra a la cuenta con tu nombre para continuar.",
  mesa_llena: "Ya hay demasiadas personas en esta cuenta. Pide desde el celular de alguien más.",
  platillo_agotado: "Se acaba de agotar algo de tu pedido. Quítalo para poder enviarlo.",
  platillo_no_existe: "Algo de tu pedido ya no está en el menú. Quítalo para poder enviarlo.",
  precio_cambio: "Cambió un precio mientras elegías. Revisa el total y vuelve a enviar.",
  pedidos_pausados: "La cocina no está recibiendo pedidos por celular. Pídele a tu mesero.",
  demasiados_pedidos: "Llegaron muchos pedidos seguidos de esta mesa. Espera unos minutos o dile a tu mesero.",
  cuenta_en_cobro: "Ya empezaron a pagar esta cuenta. Si falta algo, pídeselo a tu mesero.",
  demasiadas_solicitudes: "Ya avisamos varias veces. Si nadie llega, acércate a la caja.",
  reservacion_no_encontrada: "No encontramos esa reservación para hoy. Revisa el número y los 4 dígitos.",
  reservacion_usada: "Esa reservación ya se usó en otra cuenta.",
  reservacion_cancelada: "Esa reservación está cancelada. Consulta con tu mesero.",
  cuenta_con_reservacion: "Esta cuenta ya tiene una reservación.",
  demasiados_intentos: "No coincidió varias veces. Pídele a tu mesero que la busque.",
  nada_por_pagar: "No queda nada por pagar en esta cuenta.",
  paga_con_insuficiente: "Esa cantidad no alcanza para cubrir el importe.",
  mesero_en_camino: "Tu mesero ya va en camino. Dile a él si quieres cambiar algo.",
};
export function fallo(codigo: string, detalle?: string | null): Fallo {
  if (codigo === "cobro_ya_pedido") return { ok: false, codigo, mensaje: `${detalle} ya pidió la cuenta completa.` };
  return { ok: false, codigo: codigo in MENSAJES ? codigo : "desconocido", mensaje: MENSAJES[codigo] ?? "No se pudo completar. Intenta de nuevo o llama a tu mesero." };
}
export const SIN_CONEXION: Fallo = { ok: false, codigo: "conexion", mensaje: "No hay conexión. Intenta de nuevo; nada se va a duplicar." };
