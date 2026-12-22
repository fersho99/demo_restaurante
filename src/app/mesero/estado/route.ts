import { leerEstado } from "@/modulos/mesero/sesion";
import { SIN_RED } from "@/modulos/mesero/datos";

export const dynamic = "force-dynamic";

const ESTADOS: Record<string, number> = { sin_sesion: 401, sin_permiso: 403, no_activada: 403 };

export async function GET() {
  const cabeceras = { "Cache-Control": "no-store" };
  try {
    const r = await leerEstado();
    return Response.json(r, { status: r.ok ? 200 : (ESTADOS[r.codigo] ?? 503), headers: cabeceras });
  } catch (e) {
    console.error(e);
    return Response.json(SIN_RED, { status: 503, headers: cabeceras });
  }
}
