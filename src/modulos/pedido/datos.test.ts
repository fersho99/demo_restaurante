import { describe, expect, it } from "vitest";
import { limpiarTelefono } from "@/lib/telefono";
import { esquemaPedido, fallo } from "./datos";
import { mensajeWhatsApp } from "./mensaje";

const base = {
  clave: "00000000-0000-4000-8000-000000000009",
  tipo: "recoger" as const,
  mesa: null,
  nombre: "Ana Prueba",
  telefono: "662 123 4567",
  aviso: true as const,
  total: 95,
  partidas: [{ id: "00000000-0000-4000-8000-000000000001", cantidad: 1, notas: "" }],
};
const errores = (o: object) => esquemaPedido.safeParse({ ...base, ...o }).error?.issues.map((i) => i.path[0]) ?? [];

describe("datos del pedido", () => {
  it("limpia teléfonos", () => {
    for (const t of ["6621234567", "(662) 123-4567", "+52 662 123 4567", "+521 662 123 4567"]) expect(limpiarTelefono(t)).toBe("6621234567");
  });
  it("acepta uno completo", () => expect(errores({})).toEqual([]));
  it("pide teléfono solo fuera de la mesa", () => {
    expect(errores({ telefono: "123" })).toEqual(["telefono"]);
    expect(errores({ tipo: "mesa", mesa: 5, telefono: "" })).toEqual([]);
  });
  it("pide dirección a domicilio", () => expect(errores({ tipo: "domicilio" })).toEqual(["direccion"]));
  it("exige el aviso", () => expect(errores({ aviso: false })).toEqual(["aviso"]));
  it("marca todos los errores a la vez", () =>
    expect(errores({ tipo: "domicilio", nombre: "", telefono: "", aviso: false }).sort()).toEqual(["aviso", "direccion", "nombre", "telefono"]));
  it("limpia el texto y rechaza nombres sin letras", () => {
    expect(esquemaPedido.parse({ ...base, nombre: " Ana\n Prueba " }).nombre).toBe("Ana Prueba");
    for (const nombre of ["  ", "12345", "\u200B\u200B\u200B", "A"]) expect(errores({ nombre })).toEqual(["nombre"]);
    expect(errores({ notas: "x".repeat(501) })).toEqual(["notas"]);
    expect(errores({ telefono: "0000000000" })).toEqual(["telefono"]);
  });
  it("no filtra errores internos", () => expect(fallo('relation "pedidos" does not exist')).toMatchObject({ codigo: "desconocido" }));
});

it("arma el mensaje de WhatsApp", () => {
  expect(
    mensajeWhatsApp(
      { folio: 7, estado: "recibido", tipo_entrega: "domicilio", mesa: null, subtotal: 190, costo_envio: 35, total: 225, partidas: [{ nombre: "Taco", cantidad: 2, importe: 190, notas: "sin cebolla" }] },
      "Siete Sahuaros",
    ),
  ).toBe("Hola, Siete Sahuaros. Este es mi pedido 7.\nA domicilio\n\n2 x Taco: $190\n   Nota: sin cebolla\n\nEnvío: $35\nTotal: $225");
});
