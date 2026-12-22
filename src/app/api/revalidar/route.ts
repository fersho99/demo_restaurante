import { createHash, timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { ETIQUETA_SITIO } from "@/lib/supabase";

const huella = (t: string) => createHash("sha256").update(t).digest();

/** La llama el webhook de Supabase cuando cambia el menú, una promoción, el horario o el negocio. */
export async function POST(peticion: Request) {
  const secreto = process.env.REVALIDAR_SECRETO;
  const recibido = peticion.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  // Un secreto corto se puede adivinar probando: mejor no aceptar ninguno.
  if (!secreto || secreto.length < 24 || !timingSafeEqual(huella(recibido), huella(secreto))) return new Response(null, { status: 401 });
  revalidateTag(ETIQUETA_SITIO, { expire: 0 });
  return Response.json({ ok: true });
}
