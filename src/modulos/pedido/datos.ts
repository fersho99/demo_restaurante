import { z } from "zod";
import { limpiarTelefono } from "@/lib/telefono";
import { limpiarLinea, limpiarParrafo } from "@/lib/texto";

export type TipoEntrega = "mesa" | "recoger" | "domicilio";
export type EstadoPedido = "recibido" | "en_cocina" | "listo" | "entregado" | "cancelado";

const opcional = (max: number) => z.string().max(max * 2).transform(limpiarParrafo).pipe(z.string().max(max, `Máximo ${max} caracteres.`)).default("");

const campos = z.object({
  clave: z.uuid(),
  tipo: z.enum(["mesa", "recoger", "domicilio"]),
  mesa: z.number().int().positive().max(9999).nullable(),
  nombre: z.string().max(160).transform(limpiarLinea).pipe(z.string().regex(/\p{L}.*\p{L}/u, "Escribe tu nombre.").max(80, "Máximo 80 caracteres.")),
  telefono: z.string().max(30).default("").transform(limpiarTelefono),
  direccion: opcional(300),
  notas: opcional(500),
  aviso: z.literal(true, "Acepta el aviso de privacidad para enviar tu pedido."),
  /** Simulación: solo dice cómo respondió la tarjeta de prueba. Nunca viajan datos de tarjeta. */
  pago: z.enum(["aprobado", "rechazado"]).optional(),
  total: z.number().nonnegative().max(99_999_999),
  partidas: z
    .array(z.object({ id: z.uuid(), cantidad: z.number().int().min(1).max(50), notas: opcional(200) }))
    .min(1)
    .max(40),
});

// `when` revisa estos campos aunque falle otro: así se marcan todos los errores de una vez.
const entrega = campos.pick({ tipo: true, telefono: true, direccion: true });
const when = ({ value }: { value: unknown }) => entrega.safeParse(value).success;

export const esquemaPedido = campos
  .refine((d) => d.tipo === "mesa" || /^[2-9]\d{9}$/.test(d.telefono), { path: ["telefono"], error: "Escribe un teléfono de 10 dígitos.", when })
  .refine((d) => d.tipo !== "domicilio" || d.direccion.length >= 8, { path: ["direccion"], error: "Escribe calle, número y colonia.", when });

export type DatosPedido = z.input<typeof esquemaPedido>;

export type Fallo = { ok: false; codigo: string; mensaje: string; campos?: Record<string, string> };
export type Revision = { ok: true } | Fallo;
export type Resultado = { ok: true; token: string } | Fallo;

const MENSAJES: Record<string, string> = {
  platillo_agotado: "Se acaba de agotar un platillo de tu pedido. Quítalo para continuar.",
  platillo_no_existe: "Un platillo de tu pedido ya no está en el menú. Quítalo para continuar.",
  precio_cambio: "Cambió un precio mientras armabas tu pedido. Revisa el total y vuelve a enviar.",
  mesa_invalida: "No reconocemos esa mesa. Vuelve a escanear el código o elige pasar por tu pedido.",
  sin_domicilio: "Por ahora no hay entrega a domicilio. Puedes pasar por tu pedido.",
  cerrado: "El restaurante está cerrado. Consulta el horario y vuelve a intentarlo.",
  pedidos_pausados: "Por ahora no estamos recibiendo pedidos en línea.",
  aviso_no_aceptado: "Acepta el aviso de privacidad para enviar tu pedido.",
  demasiados_pedidos: "Ya recibimos varios pedidos tuyos. Espera unos minutos o llama al restaurante.",
  pago_requerido: "Este pedido se paga antes de enviarlo. Recarga la página para continuar.",
  pago_rechazado: "La tarjeta fue rechazada. No se cobró ni se envió tu pedido. Prueba con otra.",
  version_sin_pedidos: "Este restaurante no recibe pedidos en línea.",
};

export const fallo = (codigo: string): Fallo => ({
  ok: false,
  codigo: codigo in MENSAJES ? codigo : "desconocido",
  mensaje: MENSAJES[codigo] ?? "No se pudo guardar tu pedido. Intenta de nuevo o llama al restaurante.",
});
