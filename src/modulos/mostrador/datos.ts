import { z } from "zod";
import { sumar } from "@/lib/formato";
import { limpiarTelefono } from "@/lib/telefono";
import { limpiarLinea } from "@/lib/texto";
import type { FormaPago } from "@/modulos/mesa/datos";
import type { EstadoPedido } from "@/modulos/pedido/datos";
import { crearFallo, type Resultado } from "@/modulos/personal/resultado";

export type Reserva = {
  id: string; folio: number; estado: "pendiente" | "confirmada" | "cumplida" | "no_vino"; nombre: string; telefono: string; personas: number;
  fecha: string; hora: string; zona: string; nota: string | null; anticipo: number; origen: "web" | "telefono"; mesa_id: number | null; mesa: number | null;
  /** Minutos que lleva aquí sin mesa. */
  espera: number | null;
  /** Minutos desde su hora. Negativo: todavía no llega. */
  tarde: number;
};
export type EnEspera = { id: string; nombre: string; telefono: string | null; personas: number; espera: number };
export type MesaSala = {
  id: number; numero: number; nombre: string | null; ocupada: boolean; asientos: number | null; zona: string | null; reservable: boolean;
  /** Si está ocupada, hasta cuándo se cuenta con ella ocupada: AAAA-MM-DDTHH:MM. */
  hasta: string | null;
};
/** `por_mesas`: las mesas ya tienen asientos y cada reservación aparta una. `dura`: minutos que se aparta; 0 es todo el turno. */
export type Recepcion = { hoy: string; cupo: number | null; por_mesas: boolean; dura: number; reservas: Reserva[]; lista: EnEspera[]; mesas: MesaSala[] };

export type PideCobro = { id: number; quien: string | null; importe: number; forma: FormaPago; paga_con: number | null };
export type CuentaCaja = { id: string; mesa: number; mesero: string | null; minutos: number; total: number; anticipo: number; cobrado: number; saldo: number; piden: PideCobro[] };
export type PedidoCaja = {
  id: string; folio: number; nombre: string; telefono: string; direccion: string | null; entrega: "recoger" | "domicilio"; estado: EstadoPedido;
  pago: "al_recibir" | "simulado" | "pagado"; total: number; minutos: number; partidas: { nombre: string; cantidad: number }[];
};
export type CobroCaja = { id: string; importe: number; forma: FormaPago; hora: string; quien: string | null; mesa: number | null; pedido: number | null; anulable: boolean; anulado: boolean };
/** Efectivo que salió del cajón. Un gasto anulado se queda en la lista con el nombre de quien lo anuló. */
export type Gasto = { id: string; importe: number; motivo: string; hora: string; quien: string | null; anulado: boolean; anulo: string | null };
/** `gastos` y `gastado` faltan mientras no se aplique su migración. */
export type Turno = { id: string; abrio: string | null; desde: string; fondo: number; efectivo: number; tarjeta: number; cobros: CobroCaja[]; gastado?: number; gastos?: Gasto[] };
export const enCajon = (t: Turno) => sumar([t.fondo, t.efectivo, -(t.gastado ?? 0)]);
export type Corte = { cerro: string | null; hora: string; fecha: string; efectivo: number; tarjeta: number; dif_efectivo: number; dif_tarjeta: number };
/** `solo_caja`: los meseros no cobran, así que caja recibe el aviso con sonido. */
export type Caja = { solo_caja?: boolean; cuentas: CuentaCaja[]; pedidos: PedidoCaja[]; turno: Turno | null; ultimo: Corte | null };

export type EstadoMostrador = { yo: { nombre: string; encargado: boolean }; recepcion: Recepcion | null; caja: Caja | null };

const id = z.uuid();
const mesa = z.number().int().positive();
const dinero = z.number("Escribe la cantidad.").nonnegative("Escribe la cantidad.").max(9_999_999, "Revisa la cantidad.");
const forma = z.enum(["efectivo", "tarjeta"]);
const paso = z.enum(["pendiente", "confirmada", "cancelada", "no_vino"]);
const nombre = z.string().max(160).transform(limpiarLinea).pipe(z.string().regex(/\p{L}.*\p{L}/u, "Escribe el nombre.").max(80, "Máximo 80 caracteres."));
const telefono = z.string().max(30).transform(limpiarTelefono).pipe(z.string().regex(/^[2-9]\d{9}$/, "Escribe un teléfono de 10 dígitos."));
const personas = z.number().int().min(1, "¿Cuántos son?").max(100, "Máximo 100.");

export const esquemaAnotar = z.object({
  clave: id, nombre, telefono, personas,
  fecha: z.iso.date("Elige la fecha."),
  hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Elige la hora."),
  zona: z.string().min(1, "Elige una zona.").max(40),
  nota: z.string().max(400).transform(limpiarLinea).pipe(z.string().max(200, "Máximo 200 caracteres.")),
  forzar: z.boolean(),
});
export const esquemaEspera = z.object({ clave: id, nombre, telefono: z.union([z.literal(""), telefono], "Escribe un teléfono de 10 dígitos."), personas });

export const esquemas = {
  recepcion_mover: z.object({ p_reserva: id, p_de: paso, p_a: paso }),
  recepcion_anotar: z.object({ datos: esquemaAnotar }),
  recepcion_dar_mesa: z.object({ p_reserva: id, p_mesa: mesa.nullable() }),
  recepcion_llego: z.object({ p_reserva: id, p_mesa: mesa.nullable() }),
  recepcion_esperar: z.object({ datos: esquemaEspera }),
  recepcion_sentar: z.object({ p_espera: id, p_mesa: mesa.nullable() }),
  caja_cobrar_cuenta: z.object({
    datos: z.object({ clave: id, cuenta_id: id, importe: z.number().positive().max(9_999_999), forma_pago: forma, solicitud_id: mesa.nullable(), comensal_id: z.null() }),
  }),
  caja_cerrar_cuenta: z.object({ p_cuenta: id }),
  caja_cobrar_pedido: z.object({ p_pedido: id, p_forma: forma, p_clave: id, p_total: dinero }),
  caja_entregar: z.object({ p_pedido: id }),
  caja_abrir: z.object({ p_fondo: dinero }),
  caja_corte: z.object({ p_turno: id, p_efectivo: dinero, p_tarjeta: dinero, p_nota: z.string().max(400).transform(limpiarLinea).pipe(z.string().max(300)) }),
  anular_cobro: z.object({ p_cobro: id }),
  caja_gasto: z.object({
    datos: z.object({
      clave: id, importe: dinero.positive("Escribe cuánto salió."),
      motivo: z.string().max(160).transform(limpiarLinea).pipe(z.string().min(2, "Escribe en qué se gastó.").max(80, "Máximo 80 caracteres.")),
    }),
  }),
  caja_anular_gasto: z.object({ p_gasto: id }),
};
export type Funcion = keyof typeof esquemas;
export type Datos<F extends Funcion> = z.input<(typeof esquemas)[F]>;
export type ResultadoMostrador = Resultado<EstadoMostrador>;

export const falloMostrador = crearFallo({
  reservacion_cambio: "Alguien más ya movió esa reservación. Revisa cómo quedó.",
  reservacion_invalida: "Esa reservación ya no existe.",
  aun_no_es_hora: "Todavía no es su hora.",
  otro_dia: "Esa reservación es de otro día.",
  zona_invalida: "Esa zona ya no está disponible. Recarga la página.",
  fecha_invalida: "Esa hora ya pasó o está muy lejos.",
  cerrado: "A esa hora está cerrado.",
  sin_lugar: "Esa hora ya se llenó.",
  mesa_apartada: "Esa mesa ya está apartada para otra reservación cerca de esa hora.",
  mesa_ocupada: "Esa mesa ya tiene una cuenta abierta. Elige otra.",
  mesa_invalida: "Esa mesa ya no está disponible.",
  espera_invalida: "Ya no está en la lista.",
  cuenta_cerrada: "Esa cuenta ya se cerró.",
  cuenta_invalida: "Esa cuenta ya no existe.",
  solicitud_cerrada: "Ese cobro ya se registró o el cliente lo canceló. Revisa la cuenta.",
  excede_saldo: "Es más de lo que falta por pagar. Revisa la cuenta.",
  saldo_pendiente: "Todavía falta cobrar una parte.",
  ya_pagado: "Ese pedido ya está pagado.",
  pedido_cancelado: "Ese pedido se canceló.",
  pedido_cambio: "Cambió el total del pedido. Revísalo antes de cobrar.",
  caja_abierta: "La caja ya está abierta.",
  turno_invalido: "Ese turno ya no existe.",
  caja_cerrada: "La caja ya se cerró. Los gastos se registran con la caja abierta.",
  sin_efectivo: "Es más de lo que debe haber en el cajón. Revisa la cantidad.",
  gasto_invalido: "Ese gasto ya no existe.",
});

export const personasDe = (n: number) => (n === 1 ? "1 persona" : `${n} personas`);
export const rato = (min: number) => (min < 1 ? "un momento" : min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`);
/** Personas que llegan en cada hora de reloj de ese día. */
export function porHora(reservas: Reserva[], fecha: string) {
  const horas = new Map<number, number>();
  for (const r of reservas) if (r.fecha === fecha && r.estado !== "no_vino") horas.set(Number(r.hora.slice(0, 2)), (horas.get(Number(r.hora.slice(0, 2))) ?? 0) + r.personas);
  return [...horas].sort(([a], [b]) => a - b).map(([hora, n]) => ({ hora, personas: n }));
}
