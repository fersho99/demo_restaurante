export type Partida = { id: string; cantidad: number; notas: string };
/** `clave` identifica este contenido exacto: reintentar no duplica, cambiar el pedido la renueva. */
export type Carrito = { clave: string; partidas: Partida[] };

export const MAXIMO = 50;

/** crypto.randomUUID no existe al abrir el sitio por IP sin https, como al probar en un teléfono. */
export function nuevaClave() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export const carritoVacio = (): Carrito => ({ clave: nuevaClave(), partidas: [] });

export function cambiarCantidad(c: Carrito, id: string, delta: number): Carrito {
  const existe = c.partidas.some((p) => p.id === id);
  const partidas = (existe ? c.partidas : [...c.partidas, { id, cantidad: 0, notas: "" }])
    .map((p) => (p.id === id ? { ...p, cantidad: Math.min(MAXIMO, p.cantidad + delta) } : p))
    .filter((p) => p.cantidad > 0);
  return { clave: nuevaClave(), partidas };
}

export const cambiarNotas = (c: Carrito, id: string, notas: string): Carrito => ({
  clave: nuevaClave(),
  partidas: c.partidas.map((p) => (p.id === id ? { ...p, notas: notas.slice(0, 200) } : p)),
});

/** Lo guardado en el teléfono puede venir de una versión anterior o estar dañado. */
export function leerCarrito(texto: string | null): Carrito {
  try {
    const c = JSON.parse(texto ?? "") as Carrito;
    const validas = c.partidas.filter(
      (p) => typeof p.id === "string" && Number.isInteger(p.cantidad) && p.cantidad > 0 && p.cantidad <= MAXIMO,
    );
    if (typeof c.clave !== "string") return carritoVacio();
    return { clave: c.clave, partidas: validas.map((p) => ({ id: p.id, cantidad: p.cantidad, notas: String(p.notas ?? "").slice(0, 200) })) };
  } catch {
    return carritoVacio();
  }
}
