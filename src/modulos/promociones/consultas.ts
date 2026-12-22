import "server-only";
import { fotoPropia } from "@/lib/fotos";
import { clientePublico } from "@/lib/supabase";

export type Promocion = {
  id: string;
  titulo: string;
  descripcion: string;
  platillo_id: string | null;
  dias: number[];
  desde: string | null;
  hasta: string | null;
  imagen_url: string | null;
  imagen_alt: string;
};

export async function obtenerPromociones(): Promise<Promocion[]> {
  const { data, error } = await clientePublico()
    .from("promociones")
    .select("id,titulo,descripcion,platillo_id,dias,desde,hasta,imagen_url,imagen_alt")
    .order("orden");
  if (error) throw new Error(`No se pudieron leer las promociones: ${error.message}`);
  return data.map((p) => ({ ...p, imagen_url: fotoPropia(p.imagen_url) }));
}
