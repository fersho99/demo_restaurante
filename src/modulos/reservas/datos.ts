import { z } from "zod";
import { limpiarTelefono } from "@/lib/telefono";
import { limpiarLinea } from "@/lib/texto";
import { hora12 } from "@/modulos/sucursal/horario";
import { fechaLarga } from "./horas";

/** 8 significa "8 o más". */
export const PERSONAS = [2, 4, 6, 8] as const;
export const textoPersonas = (n: number) => (n >= 8 ? "8 o más personas" : `${n} personas`);

export const esquemaReserva = z.object({
  clave: z.uuid(),
  nombre: z.string().max(160).transform(limpiarLinea).pipe(z.string().regex(/\p{L}.*\p{L}/u, "Escribe tu nombre.").max(80, "Máximo 80 caracteres.")),
  telefono: z.string().max(30).transform(limpiarTelefono).pipe(z.string().regex(/^[2-9]\d{9}$/, "Escribe un teléfono de 10 dígitos.")),
  personas: z.literal(PERSONAS, "Elige cuántas personas son."),
  fecha: z.iso.date("Elige la fecha."),
  hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Elige la hora."),
  zona: z.string().min(1, "Elige una zona.").max(40),
  aviso: z.literal(true, "Acepta el aviso de privacidad para reservar."),
});

export type DatosReserva = Omit<z.input<typeof esquemaReserva>, "personas"> & { personas: number };
export type ReservaHecha = { folio: number; nombre: string; personas: number; fecha: string; hora: string; zona: string };
export type ResultadoReserva = { ok: true; reserva: ReservaHecha } | { ok: false; mensaje: string; campos?: Record<string, string> };

const MENSAJES: Record<string, string> = {
  reservas_pausadas: "Por ahora no estamos recibiendo reservaciones en línea. Llama al restaurante.",
  aviso_no_aceptado: "Acepta el aviso de privacidad para reservar.",
  zona_invalida: "Esa zona ya no está disponible. Recarga la página y elige otra.",
  fecha_invalida: "Esa hora ya pasó o está muy lejos. Elige otra fecha.",
  cerrado: "A esa hora está cerrado. Elige otra.",
  demasiadas_reservas: "Ya recibimos varias reservaciones tuyas. Espera unos minutos o llama al restaurante.",
};
export const falloReserva = (codigo: string): ResultadoReserva => ({
  ok: false,
  mensaje: MENSAJES[codigo] ?? "No se pudo guardar tu reservación. Intenta de nuevo o llama al restaurante.",
});

export const mensajeReserva = (r: ReservaHecha, negocio: string) =>
  [`Hola, ${negocio}. Quiero confirmar mi reservación ${r.folio}.`, `A nombre de ${r.nombre}`, textoPersonas(r.personas), `${fechaLarga(r.fecha)}, ${hora12(r.hora)}`, r.zona].join("\n");
