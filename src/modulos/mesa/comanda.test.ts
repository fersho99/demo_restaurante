import { describe, expect, it } from "vitest";
import { cambiar, comandaVacia, editar, leerComanda } from "./comanda";
import { fallo, parteIgual } from "./datos";

describe("comanda", () => {
  it("conserva notas y lo compartido al cambiar cantidades, y renueva la clave", () => {
    const a = editar(cambiar(comandaVacia(7), "x", 1), "x", { compartida: true, notas: "sin sal" });
    const b = cambiar(cambiar(a, "x", 1), "y", 1);
    expect(b.partidas).toEqual([{ id: "x", cantidad: 2, notas: "sin sal", compartida: true }, { id: "y", cantidad: 1, notas: "", compartida: false }]);
    expect(b.clave).not.toBe(a.clave);
    expect(cambiar(b, "x", -2).partidas).toHaveLength(1);
  });
  it("lo elegido en otra cuenta no pasa a la nueva", () => {
    const c = cambiar(comandaVacia(7), "x", 1);
    expect(leerComanda(JSON.stringify(c), 7)).toEqual(c);
    for (const t of [JSON.stringify(c), null, "{", '{"cuenta":8}']) expect(leerComanda(t, 8).partidas).toEqual([]);
  });
});

it("las partes iguales coinciden con la base", () => {
  expect(parteIgual(529, 3)).toBe(176.34);
  expect(parteIgual(444, 2)).toBe(222);
  expect(parteIgual(100.1, 1)).toBe(100.1);
});

it("los errores internos no llegan al cliente", () => {
  expect(fallo('relation "cuentas" does not exist').codigo).toBe("desconocido");
  expect(fallo("cobro_ya_pedido", "Ana").mensaje).toBe("Ana ya pidió la cuenta completa.");
});
