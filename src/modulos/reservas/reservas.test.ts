import { describe, expect, it } from "vitest";
import { esquemaReserva, mensajeReserva } from "./datos";
import { horasPara, libresEn, sumarDias } from "./horas";

const ZONA = "America/Hermosillo";
const horarios = [{ dia: 1, abre: "08:00:00", cierra: "22:00:00" }, { dia: 5, abre: "18:00:00", cierra: "02:00:00" }];
const antes = new Date("2027-01-01T12:00:00Z");

describe("horas para reservar", () => {
  it("van de la apertura a una hora antes del cierre", () => {
    const h = horasPara("2027-01-04", horarios, ZONA, antes);
    expect([h[0], h.at(-1), h.length]).toEqual(["08:00", "21:00", 27]);
  });
  it("hoy solo las que faltan", () => expect(horasPara("2027-01-04", horarios, ZONA, new Date("2027-01-05T02:40:00Z"))).toEqual(["20:00", "20:30", "21:00"]));
  it("si cierra pasada la medianoche llega al final del día", () => expect(horasPara("2027-01-08", horarios, ZONA, antes).at(-1)).toBe("23:30"));
  it("un día cerrado no tiene horas", () => expect(horasPara("2027-01-05", horarios, ZONA, antes)).toEqual([]));
  it("suma días al cambiar de año", () => expect(sumarDias("2026-12-22", 90)).toBe("2027-03-22"));
});

const buena = { clave: crypto.randomUUID(), nombre: " Ana  Prueba ", telefono: "+52 (662) 123-4567", personas: 8, fecha: "2027-01-04", hora: "20:00", zona: "Terraza", aviso: true };

it("limpia los datos y marca todos los errores juntos", () => {
  expect(esquemaReserva.parse(buena)).toMatchObject({ nombre: "Ana Prueba", telefono: "6621234567" });
  const r = esquemaReserva.safeParse({ ...buena, nombre: "", telefono: "12", personas: 0, fecha: "", hora: "", zona: "", aviso: false });
  expect(new Set(r.error!.issues.map((i) => i.path[0]))).toEqual(new Set(["nombre", "telefono", "personas", "fecha", "hora", "zona", "aviso"]));
});

it("una hora sin reservaciones no tiene límite", () => {
  const cupo = [{ fecha: "2027-01-04", hora: 20, libres: 3 }];
  expect([libresEn(cupo, "2027-01-04", "20:30"), libresEn(cupo, "2027-01-04", "21:00"), libresEn(cupo, "2027-01-05", "20:30")]).toEqual([3, Infinity, Infinity]);
});

it("arma el mensaje de WhatsApp", () =>
  expect(mensajeReserva({ folio: 3, nombre: "Ana", personas: 8, fecha: "2027-01-04", hora: "20:00", zona: "Terraza", anticipo: 800 }, "Siete Sahuaros")).toBe(
    "Hola, Siete Sahuaros. Quiero confirmar mi reservación 3.\nA nombre de Ana\n8 personas\nlunes 4 de enero, 8 p.m.\nTerraza\nAnticipo: $800 (pago simulado)",
  ));
