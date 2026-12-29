import { expect, it } from "vitest";
import { esquemaAlta, esquemaContacto, esquemaPlatillo, esquemaPromocion, fallasDe, proponerUsuario } from "./administrar";
import { esquemaAccion } from "./datos";
import { credenciales } from "@/modulos/personal/credenciales";

const id = "11111111-1111-4111-8111-111111111111";
const platillo = { id, categoria_id: id, nombre: " Taco  de\u200b carne ", descripcion: "Con\nsalsa", precio: 95, foto: null, activo: true, disponible: true, despues: "" };

it("propone un usuario que se puede escribir y que no existe", () => {
  expect(proponerUsuario("José Luis Ruiz", [])).toBe("jose");
  expect(proponerUsuario("José Luis Ruiz", ["jose"])).toBe("jose.luis");
  expect(proponerUsuario("José", ["jose", "jose2"])).toBe("jose3");
  expect(proponerUsuario("Al", [])).toBe("al2");
  expect(proponerUsuario("  ", [])).toBe("");
  for (const n of ["Ñoño O'Brien", "Al", "María-José de la Luz"]) expect(esquemaAlta.safeParse({ nombre: n, usuario: proponerUsuario(n, []), rol: "mesero" }).success, n).toBe(true);
});

it("limpia los textos y dice qué campo falta", () => {
  expect(esquemaPlatillo.parse(platillo)).toMatchObject({ nombre: "Taco de carne", descripcion: "Con salsa" });
  const r = esquemaPlatillo.safeParse({ ...platillo, nombre: "--", precio: 0 });
  expect(fallasDe(r.error!)).toEqual({ nombre: "Escribe el nombre.", precio: "Escribe el precio." });
  expect(esquemaPromocion.safeParse({ id, titulo: "x", descripcion: "", platillo_id: null, precio: null, dias: [1], desde: "2027-02-02", hasta: "2027-02-01", foto: null, activa: true }).success).toBe(false);
  expect(esquemaContacto.parse({ telefono: "+52 (662) 123-4567", whatsapp: "6621234567", calle: "A 1", colonia: "", ciudad: "H", estado: "S", codigo_postal: "" }).telefono).toBe("6621234567");
});

it("nadie puede pedir un dueño ni un puesto inventado", () => {
  for (const rol of ["dueno", "otro", null]) expect(esquemaAccion.safeParse({ tipo: "alta", datos: { nombre: "A B", usuario: "abc", rol } }).success).toBe(false);
});

it("se entra con usuario o con correo", () => {
  const correo = (c: string) => credenciales.safeParse({ correo: c, clave: "x" }).data?.correo;
  expect(correo(" Ángel ")).toBe("angel@equipo.internal");
  expect(correo("Ana@Ejemplo.com")).toBe("ana@ejemplo.com");
  expect([correo(""), correo("a b"), correo("a@")]).toEqual([undefined, undefined, undefined]);
  expect(credenciales.safeParse({ correo: "ana", clave: "x", nueva: "corta" }).success).toBe(false);
});
