import { describe, expect, it } from "vitest";
import { importe, sumar } from "@/lib/formato";
import { cambiarCantidad, cambiarNotas, carritoVacio, leerCarrito, MAXIMO } from "./carrito";

describe("carrito", () => {
  it("agrega, suma y quita", () => {
    let c = cambiarCantidad(carritoVacio(), "a", 1);
    c = cambiarCantidad(cambiarCantidad(c, "a", 1), "b", 1);
    expect(c.partidas.map((p) => [p.id, p.cantidad])).toEqual([["a", 2], ["b", 1]]);
    expect(cambiarCantidad(c, "b", -1).partidas).toHaveLength(1);
  });
  it("renueva la clave al cambiar, para no confundirlo con el pedido anterior", () => {
    const c = cambiarCantidad(carritoVacio(), "a", 1);
    expect(cambiarCantidad(c, "a", 1).clave).not.toBe(c.clave);
    expect(cambiarNotas(c, "a", "sin cebolla").clave).not.toBe(c.clave);
  });
  it("respeta el máximo de la base", () => expect(cambiarCantidad(carritoVacio(), "a", 99).partidas[0]?.cantidad).toBe(MAXIMO));
  it("sobrevive a datos dañados", () => {
    for (const t of [null, "", "{", "null", "[]", '{"partidas":3}']) expect(leerCarrito(t).partidas).toEqual([]);
    expect(leerCarrito('{"clave":"x","partidas":[{"id":"a","cantidad":-2},{"id":"b","cantidad":1}]}').partidas).toEqual([{ id: "b", cantidad: 1, notas: "" }]);
  });
  it("suma centavos exactos", () => expect(sumar([importe(0.1, 3), importe(19.99, 2)])).toBe(40.28));
});
