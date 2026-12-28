import type { Platillo } from "@/modulos/menu/tipos";

/** Los platillos que recorre la portada: los ubicados en su foto, si son dos o más. */
export function destacadosDe(platillos: Platillo[]) {
  const ubicados = platillos
    .filter((p) => p.destacado && p.disponible && p.foco_x !== null && p.foco_y !== null && p.foco_ancho !== null)
    .sort((a, b) => a.destacado_orden - b.destacado_orden);
  return ubicados.length > 1 ? ubicados : [];
}
