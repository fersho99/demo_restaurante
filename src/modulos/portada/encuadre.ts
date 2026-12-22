export type Parada = { x: number; y: number; ancho: number; lado: "izq" | "der" };
export type Pantalla = { ancho: number; alto: number };

const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Parte de la foto que se ve al inicio. Es la misma que pone el CSS con object-position. */
export const INICIO = { celular: 0.28, escritorio: 0.5 };
export const esEscritorio = (p: Pantalla) => p.ancho >= 900;

/** Tamaño de la foto al cubrir la pantalla; la animación solo la acerca desde ahí. */
export function base(p: Pantalla, proporcion: number) {
  const ancho = Math.max(p.ancho, p.alto * proporcion);
  return { ancho, alto: ancho / proporcion };
}

export function encuadre(p: Pantalla, proporcion: number, parada?: Parada) {
  const b = base(p, proporcion);
  const escritorio = esEscritorio(p);
  if (!parada) return { scale: 1, x: (p.ancho - b.ancho) * INICIO[escritorio ? "escritorio" : "celular"], y: 0 };

  const cabe = escritorio ? Math.min(p.ancho * 0.56, p.alto * 0.98) : Math.min(p.ancho * 1.02, p.alto * 0.52);
  const scale = Math.max(1, cabe / (parada.ancho * b.ancho));
  const [w, h] = [b.ancho * scale, b.alto * scale];
  const centroX = escritorio ? p.ancho * (parada.lado === "izq" ? 0.69 : 0.31) : p.ancho / 2;
  const y = p.alto * (escritorio ? 0.52 : 0.36) - parada.y * h;
  return {
    scale,
    x: limitar(centroX - parada.x * w, p.ancho - w, 0),
    // En celular la foto puede terminar antes que la pantalla: debajo va el texto sobre fondo oscuro.
    y: escritorio ? limitar(y, p.alto - h, 0) : Math.min(0, y),
  };
}
