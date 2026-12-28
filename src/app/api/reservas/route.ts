import { obtenerCupo } from "@/modulos/reservas/cupo";

export const dynamic = "force-dynamic";

/** Cuántas personas caben todavía en las horas que ya tienen reservaciones. */
export async function GET() {
  try {
    return Response.json(await obtenerCupo(), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "no_disponible" }, { status: 503 });
  }
}
