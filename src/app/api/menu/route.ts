import { obtenerEstadoMenu } from "@/modulos/menu/consultas";

export const dynamic = "force-dynamic";

/** Precio y disponibilidad al momento, para las páginas ya abiertas. */
export async function GET() {
  try {
    return Response.json(await obtenerEstadoMenu(), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "no_disponible" }, { status: 503 });
  }
}
