import { describe, expect, it } from "vitest";
import { base, encuadre, type Parada } from "./encuadre";

const paradas: Parada[] = [
  { x: 0.235, y: 0.205, ancho: 0.34, lado: "der" },
  { x: 0.405, y: 0.775, ancho: 0.245, lado: "izq" },
  { x: 0.905, y: 0.47, ancho: 0.23, lado: "izq" },
];
const pantallas = [[320, 568], [390, 844], [768, 1024], [1024, 768], [1366, 768], [1920, 1080], [2560, 1080]];

describe("encuadre de la portada", () => {
  it.each(pantallas)("nunca deja huecos a los lados en %i x %i", (ancho, alto) => {
    const p = { ancho: ancho!, alto: alto! };
    const b = base(p, 1.5);
    for (const parada of [undefined, ...paradas]) {
      const e = encuadre(p, 1.5, parada);
      expect(e.x).toBeLessThanOrEqual(0);
      expect(e.y).toBeLessThanOrEqual(0);
      expect(e.x + b.ancho * e.scale).toBeGreaterThanOrEqual(p.ancho - 0.01);
      if (p.ancho >= 900) expect(e.y + b.alto * e.scale).toBeGreaterThanOrEqual(p.alto - 0.01);
    }
  });
});
