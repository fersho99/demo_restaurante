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
  color_oscuro: string;
  color_acento: string;
};

export const obtenerNegocio = cache(async (): Promise<Negocio> => {
  const { data, error } = await clientePublico().from("negocio").select("*").single();
  if (error) throw new Error(`No se pudo leer el negocio: ${error.message}`);
  return { ...data, portada_url: fotoPropia(data.portada_url), lugar_url: fotoPropia(data.lugar_url) };
});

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
