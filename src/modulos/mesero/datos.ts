import { z } from "zod";
import { limpiarParrafo } from "@/lib/texto";
import type { FormaPago, Motivo, PartidaCuenta } from "@/modulos/mesa/datos";
import type { EstadoPedido } from "@/modulos/pedido/datos";

export type Persona = { id: string; nombre: string; debe: number };
export type PedidoMesa = { id: string; folio: number; estado: EstadoPedido; comensal: string | null; minutos: number; partidas: PartidaCuenta[] };
export type CobroHecho = { id: string; importe: number; forma: FormaPago; comensal: string | null };
export type CuentaMesa = {
  id: string; folio: number; minutos: number; total: number; anticipo: number; cobrado: number; saldo: number;
  reservacion: { folio: number; nombre: string } | null;
  comensales: Persona[]; pedidos: PedidoMesa[]; cobros: CobroHecho[];
};
export type MesaMesero = { id: number; numero: number; nombre: string | null; mia: boolean; asignada: boolean; cuenta: CuentaMesa | null };
export type Aviso = {
  id: number; mesa: number; mesa_id: number; cuenta: string | null; tipo: "abrir" | "ayuda" | "cobro"; motivo: Motivo | null; estado: "pendiente" | "en_camino";
  forma: FormaPago | null; importe: number | null; paga_con: number | null; quien: string | null; atiende: string | null; atiendo_yo: boolean; segundos: number;
};
export type EstadoMesero = {
  yo: { id: string; nombre: string; encargado: boolean };
  mesas: MesaMesero[];
  avisos: Aviso[];
  equipo: { id: string; nombre: string; mesas: number[] }[];
};

/** Pasado este tiempo sin respuesta, el aviso le llega a todos. */
export const ESPERA = 120;
/** Le toca a quien tiene la mesa; si nadie la tiene o ya esperó mucho, a todos. */
export function meToca(a: Aviso, mesas: MesaMesero[]) {
  if (a.estado === "en_camino") return a.atiendo_yo;
  const m = mesas.find((x) => x.id === a.mesa_id);
  return !m || m.mia || !m.asignada || a.segundos >= ESPERA;
}

const id = z.uuid();
const numero = z.number().int().positive();
export const esquemas = {
  abrir_mesa: z.object({ p_mesa: numero }),
  atender_solicitud: z.object({ p_solicitud: numero, p_estado: z.enum(["en_camino", "atendida", "cancelada"]) }),
  registrar_cobro: z.object({
    datos: z.object({
      clave: id, cuenta_id: id, importe: z.number().positive().max(9_999_999), forma_pago: z.enum(["efectivo", "tarjeta"]),
      solicitud_id: numero.nullable(), comensal_id: id.nullable(),
    }),
  }),
  cerrar_cuenta: z.object({ p_cuenta: id, p_con_saldo: z.boolean() }),
  mesero_pedir: z.object({
    p_cuenta: id,
    datos: z.object({
      clave_cliente: id, comensal_id: id.nullable(), total_visto: z.number().nonnegative().max(99_999_999),
      partidas: z.array(z.object({ platillo_id: id, cantidad: z.number().int().min(1).max(50), notas: z.string().max(400).transform(limpiarParrafo).pipe(z.string().max(200)) })).min(1).max(40),
    }),
  }),
  cambiar_mesa: z.object({ p_cuenta: id, p_mesa: numero }),
  entregar_pedido: z.object({ p_pedido: id }),
  anular_cobro: z.object({ p_cobro: id }),
  asignar_mesa: z.object({ p_usuario: id, p_mesa: numero, p_asignar: z.boolean() }),
};
export type Funcion = keyof typeof esquemas;
export type Datos<F extends Funcion> = z.input<(typeof esquemas)[F]>;

export type FalloMesero = { ok: false; codigo: string; mensaje: string };
export type ResultadoMesero = { ok: true; estado?: EstadoMesero } | FalloMesero;

const MENSAJES: Record<string, string> = {
  sin_sesion: "Tu sesión terminó. Vuelve a entrar.",
  sin_permiso: "Tu cuenta no tiene acceso a esta pantalla. Pide al encargado que te agregue.",
  solo_encargado: "Eso solo lo puede hacer el encargado.",
  mesa_invalida: "Esa mesa ya no está disponible.",
  mesa_ocupada: "Esa mesa ya tiene una cuenta abierta. Elige otra.",
  cuenta_cerrada: "Esa cuenta ya se cerró.",
  cuenta_invalida: "Esa cuenta ya no existe.",
  solicitud_cerrada: "Ese cobro ya se registró o el cliente lo canceló. Revisa la cuenta.",
  solicitud_invalida: "Ese aviso ya no existe.",
  excede_saldo: "Es más de lo que falta por pagar. Revisa la cuenta.",
  saldo_pendiente: "Todavía falta cobrar una parte.",
  platillo_agotado: "Se acaba de agotar algo del pedido. Quítalo para enviarlo.",
  platillo_no_existe: "Algo del pedido ya no está en el menú. Quítalo para enviarlo.",
  precio_cambio: "Cambió un precio. Revisa el total y vuelve a enviar.",
  pedidos_pausados: "Los pedidos están en pausa. Consulta con el encargado.",
  no_activada: "Esta pantalla todavía no está activada en la base de datos.",
};
export const falloMesero = (codigo: string): FalloMesero => ({ ok: false, codigo, mensaje: MENSAJES[codigo] ?? "No se pudo completar. Intenta de nuevo." });
export const SIN_RED: FalloMesero = { ok: false, codigo: "conexion", mensaje: "No hay conexión. Intenta de nuevo; nada se va a duplicar." };
