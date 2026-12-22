import { leerMesa } from "@/modulos/mesa/consultas";
import { leerLlave } from "@/modulos/mesa/llave";

export const dynamic = "force-dynamic";

/** Consulta ligera que repite la página mientras está a la vista. Los celulares nunca leen la base directamente. */
export async function GET(_: Request, { params }: RouteContext<"/m/[codigo]/estado">) {
  const cabeceras = { "Cache-Control": "no-store" };
  try {
    const estado = await leerMesa((await params).codigo, await leerLlave());
    return Response.json(estado ?? { error: "mesa_invalida" }, { status: estado ? 200 : 404, headers: cabeceras });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "no_disponible" }, { status: 503, headers: cabeceras });
  }
}
