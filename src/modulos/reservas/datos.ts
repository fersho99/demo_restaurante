import { z } from "zod";
import { pesos } from "@/lib/formato";
import { limpiarTelefono } from "@/lib/telefono";
import { limpiarLinea } from "@/lib/texto";
import { hora12 } from "@/modulos/sucursal/horario";
import { fechaLarga } from "./horas";

/** Un grupo más grande se arregla por teléfono. */
export const MAXIMO_PERSONAS = 20;
export const textoPersonas = (n: number) => (n === 1 ? "1 persona" : `${n} personas`);

export const esquemaReserva = z.object({
  clave: z.uuid(),
  nombre: z.string().max(160).transform(limpiarLinea).pipe(z.string().regex(/\p{L}.*\p{L}/u, "Escribe tu nombre.").max(80, "Máximo 80 caracteres.")),
  telefono: z.string().max(30).transform(limpiarTelefono).pipe(z.string().regex(/^[2-9]\d{9}$/, "Escribe un teléfono de 10 dígitos.")),
  personas: z.number().int().min(1, "Elige cuántas personas son.").max(MAXIMO_PERSONAS),
  fecha: z.iso.date("Elige la fecha."),
  hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Elige la hora."),
  zona: z.string().min(1, "Elige una zona.").max(40),
  aviso: z.literal(true, "Acepta el aviso de privacidad para reservar."),
  /** Simulación: el total que vio el cliente y cómo respondió la tarjeta de prueba. Nunca viajan datos de tarjeta. */
  pago: z.object({ anticipo: z.number().positive().max(1_000_000), respuesta: z.enum(["aprobado", "rechazado"]) }).optional(),
});

export type DatosReserva = z.input<typeof esquemaReserva>;
export type ReservaHecha = { folio: number; nombre: string; personas: number; fecha: string; hora: string; zona: string; anticipo: number };
/** `anticipo` llega cuando los datos están bien y solo falta pagar ese total. */
export type FalloReserva = { ok: false; mensaje: string; campos?: Record<string, string>; anticipo?: number };
export type ResultadoReserva = { ok: true; reserva: ReservaHecha } | FalloReserva;

const MENSAJES: Record<string, string> = {
  reservas_pausadas: "Por ahora no estamos recibiendo reservaciones en línea. Llama al restaurante.",
  aviso_no_aceptado: "Acepta el aviso de privacidad para reservar.",
  zona_invalida: "Esa zona ya no está disponible. Recarga la página y elige otra.",
  fecha_invalida: "Esa hora ya pasó o está muy lejos. Elige otra fecha.",
  cerrado: "A esa hora está cerrado. Elige otra.",
  pago_rechazado: "La tarjeta fue rechazada. No se cobró ni se guardó tu reservación. Prueba con otra.",
  demasiadas_reservas: "Ya recibimos varias reservaciones tuyas. Espera unos minutos o llama al restaurante.",
};
/** `libres`: cuántas personas caben todavía a esa hora. */
export function sinLugar(libres: number): FalloReserva {
  const mensaje = libres > 0 ? `A esa hora solo hay lugar para ${libres === 1 ? "1 persona" : `${libres} personas`}. Elige otra o llámanos.` : "Esa hora se acaba de llenar. Elige otra.";
  return { ok: false, mensaje, campos: { hora: mensaje } };
}
export const falloReserva = (codigo: string): FalloReserva => ({
  ok: false,
  mensaje: MENSAJES[codigo] ?? "No se pudo guardar tu reservación. Intenta de nuevo o llama al restaurante.",
});

export const mensajeReserva = (r: ReservaHecha, negocio: string) =>
  [`Hola, ${negocio}. Quiero confirmar mi reservación ${r.folio}.`, `A nombre de ${r.nombre}`, textoPersonas(r.personas), `${fechaLarga(r.fecha)}, ${hora12(r.hora)}`, `Zona preferida: ${r.zona}`, ...(r.anticipo ? [`Anticipo: ${pesos(r.anticipo)} (pago simulado)`] : [])].join("\n");
