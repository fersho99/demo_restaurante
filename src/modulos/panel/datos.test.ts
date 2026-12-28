import { expect, test } from "vitest";
import { paraContador, type Rango } from "./datos";

const r = { por_dia: [{ fecha: "2027-01-03", mesas: 100.5, llevar: 20, efectivo: 50, tarjeta: 70.5, en_linea: 0 }] } as Rango;

test("un renglón por día, con acentos para Excel y aviso si hay ejemplos", () => {
  const limpio = paraContador(r, false);
  expect(limpio.startsWith("\uFEFFFecha,")).toBe(true);
  expect(limpio.split("\r\n")[1]).toBe("2027-01-03,100.50,20.00,120.50,50.00,70.50,0.00");
  expect(limpio).not.toContain("ejemplo");
  expect(paraContador(r, true)).toContain("Incluye ventas de ejemplo");
});
