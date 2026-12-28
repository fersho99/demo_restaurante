import type { Leido } from "./resultado";
import { SIN_RED } from "./resultado";

const ESTADOS: Record<string, number> = { sin_sesion: 401, sin_permiso: 403, no_activada: 403 };

/** Lo que la pantalla consulta cada pocos segundos. */
export const rutaDeEstado = <E>(leer: () => Promise<Leido<E>>) => async () => {
  const cabeceras = { "Cache-Control": "no-store" };
  try {
    const r = await leer();
    return Response.json(r, { status: r.ok ? 200 : (ESTADOS[r.codigo] ?? 503), headers: cabeceras });
  } catch (e) {
    console.error(e);
    return Response.json(SIN_RED, { status: 503, headers: cabeceras });
  }
};
