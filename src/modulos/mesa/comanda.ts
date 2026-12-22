import { cambiarCantidad, nuevaClave, type Partida } from "@/modulos/pedido/carrito";

/** Lo que alguien está eligiendo y todavía no manda a cocina. Pertenece a una sola cuenta. */
export type PartidaComanda = Partida & { compartida: boolean };
export type Comanda = { cuenta: number; clave: string; partidas: PartidaComanda[] };

export const comandaVacia = (cuenta: number): Comanda => ({ cuenta, clave: nuevaClave(), partidas: [] });

export function cambiar(c: Comanda, id: string, delta: number): Comanda {
  const { clave, partidas } = cambiarCantidad(c, id, delta);
  const compartidas = new Set(c.partidas.filter((p) => p.compartida).map((p) => p.id));
  return { cuenta: c.cuenta, clave, partidas: partidas.map((p) => ({ ...p, compartida: compartidas.has(p.id) })) };
}

/** Cualquier cambio renueva la clave: reintentar lo mismo no duplica, mandar algo distinto sí es otro pedido. */
export const editar = (c: Comanda, id: string, cambio: Partial<Pick<PartidaComanda, "notas" | "compartida">>): Comanda => ({
  ...c,
  clave: nuevaClave(),
  partidas: c.partidas.map((p) => (p.id === id ? { ...p, ...cambio } : p)),
});

/** Lo guardado puede ser de una visita anterior o estar dañado: entonces se empieza de cero. */
export function leerComanda(texto: string | null, cuenta: number): Comanda {
  try {
    const c = JSON.parse(texto ?? "") as Comanda;
    if (c.cuenta !== cuenta || typeof c.clave !== "string") return comandaVacia(cuenta);
    const partidas = c.partidas
      .filter((p) => typeof p.id === "string" && Number.isInteger(p.cantidad) && p.cantidad > 0 && p.cantidad <= 50)
      .map((p) => ({ id: p.id, cantidad: p.cantidad, notas: String(p.notas ?? "").slice(0, 200), compartida: p.compartida === true }));
    return { cuenta, clave: c.clave, partidas };
  } catch {
    return comandaVacia(cuenta);
  }
}
