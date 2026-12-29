import "server-only";
import { cache } from "react";
import type { Version } from "@/config/versiones";
import { fotoPropia } from "@/lib/fotos";
import { clientePublico } from "@/lib/supabase";
import type { Horario } from "./horario";

export type Negocio = {
  nombre: string;
  descripcion: string;
  tipo_cocina: string;
  telefono: string;
  whatsapp: string;
  calle: string;
  colonia: string | null;
  ciudad: string;
  estado: string;
  codigo_postal: string | null;
  latitud: number | null;
  longitud: number | null;
  zona_horaria: string;
  version: Version;
  es_demo: boolean;
  acepta_pedidos: boolean;
  exigir_horario: boolean;
  ofrece_domicilio: boolean;
  costo_envio: number;
  aviso_privacidad: string;
  portada_url: string | null;
  portada_alt: string;
  lugar_url: string | null;
  lugar_alt: string;
  lugar_titulo: string;
  /** Faltan mientras no se aplique la migración de reservaciones: la sección queda oculta. */
  acepta_reservaciones?: boolean;
  zonas_reserva?: string[];
  reserva_texto?: string;
  /** Faltan mientras no se aplique la migración de anticipo: se reserva sin pagar. */
  anticipo_por_persona?: number;
  anticipo_texto?: string;
  /** Falta mientras no se aplique la migración de pago: se paga al recibir. */
  pago_anticipado?: boolean;
  color_oscuro: string;
  color_acento: string;
  /** Días sueltos en que no abre, AAAA-MM-DD. */
  cerrados: string[];
};

async function leerNegocio(fresco: boolean): Promise<Negocio> {
  const base = clientePublico({ fresco });
  const [{ data, error }, cerrados] = await Promise.all([base.from("negocio").select("*").single(), base.from("dias_cerrados").select("fecha").order("fecha")]);
  if (error) throw new Error(`No se pudo leer el negocio: ${error.message}`);
  // Sin su migración no hay días cerrados.
  if (cerrados.error && !["PGRST205", "42P01"].includes(cerrados.error.code)) throw new Error(`No se pudieron leer los días cerrados: ${cerrados.error.message}`);
  return { ...data, cerrados: cerrados.data?.map((c) => c.fecha as string) ?? [], portada_url: fotoPropia(data.portada_url), lugar_url: fotoPropia(data.lugar_url) };
}

export const obtenerNegocio = cache(() => leerNegocio(false));
/** Sin caché, para las páginas del pedido: el pago, el envío y el teléfono deben ser los vigentes. */
export const obtenerNegocioActual = cache(() => leerNegocio(true));

export const obtenerHorarios = cache(async (): Promise<Horario[]> => {
  const { data, error } = await clientePublico().from("horarios").select("dia,abre,cierra").order("dia").order("abre");
  if (error) throw new Error(`No se pudieron leer los horarios: ${error.message}`);
  return data;
});

export function enlaceMapa(n: Negocio) {
  const lugar =
    n.latitud !== null && n.longitud !== null
      ? `${n.latitud},${n.longitud}`
      : [n.calle, n.colonia, n.ciudad, n.estado].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(lugar)}`;
}
