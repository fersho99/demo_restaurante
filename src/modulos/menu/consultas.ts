import "server-only";
import { cache } from "react";
import { fotoPropia } from "@/lib/fotos";
import { clientePublico } from "@/lib/supabase";
import type { EstadoPlatillo, Platillo } from "./tipos";

const COLUMNAS =
  "id,categoria_nombre,slug,nombre,descripcion,imagen_url,imagen_alt,disponible,precio_regular,precio,destacado,destacado_orden,foco_x,foco_y,foco_ancho";

export const obtenerMenu = cache(async (): Promise<Platillo[]> => {
  const { data, error } = await clientePublico().from("menu_publico").select(COLUMNAS).order("categoria_orden").order("orden");
  if (error) throw new Error(`No se pudo leer el menú: ${error.message}`);
  return (data as Platillo[]).map((p) => ({ ...p, imagen_url: fotoPropia(p.imagen_url) }));
});

let enCurso: Promise<EstadoPlatillo[]> | undefined;

/** Las peticiones simultáneas comparten una sola consulta: muchas visitas no se vuelven muchas consultas. */
export function obtenerEstadoMenu() {
  return (enCurso ??= leerEstado().finally(() => (enCurso = undefined)));
}

async function leerEstado(): Promise<EstadoPlatillo[]> {
  const { data, error } = await clientePublico({ fresco: true }).from("menu_publico").select("id,disponible,precio,precio_regular");
  if (error) throw new Error(`No se pudo leer el menú: ${error.message}`);
  return data;
}
