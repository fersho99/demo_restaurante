import { describe, expect, it } from "vitest";
import { agruparHorarios, estadoHorario, type Horario } from "./horario";

const zona = "America/Hermosillo";
const h = (dia: number, abre: string, cierra: string): Horario => ({ dia, abre: `${abre}:00`, cierra: `${cierra}:00` });
const semana = [h(0, "08:00", "17:00"), ...[1, 2, 3, 4].map((d) => h(d, "08:00", "22:00")), h(5, "08:00", "23:00"), h(6, "08:00", "23:00")];
const en = (iso: string, horarios = semana) => estadoHorario(horarios, zona, new Date(iso)).texto;

describe("estado del horario", () => {
  it("dice hasta qué hora está abierto", () => expect(en("2027-01-04T10:00-07:00")).toBe("Abierto hasta las 10 p.m."));
  it("antes de abrir", () => expect(en("2027-01-04T07:00-07:00")).toBe("Cerrado, abre hoy a las 8 a.m."));
  it("después de cerrar", () => expect(en("2027-01-04T22:00-07:00")).toBe("Cerrado, abre mañana a las 8 a.m."));
  it("usa la hora del restaurante, no la del visitante", () => expect(en("2027-01-05T04:30Z")).toContain("Abierto"));
  it("cruza la medianoche", () => {
    const noche = [h(6, "19:00", "02:00")];
    expect(en("2027-01-10T01:00-07:00", noche)).toBe("Abierto hasta las 2 a.m.");
    expect(en("2027-01-10T03:00-07:00", noche)).toBe("Cerrado, abre el sábado a las 7 p.m.");
  });
  it("sin horarios", () => expect(en("2027-01-04T10:00-07:00", [])).toBe("Cerrado"));
});

it("agrupa días iguales", () => {
  expect(agruparHorarios(semana.slice(1)).map((g) => `${g.nombre}: ${g.horas}`)).toEqual([
    "Lunes a jueves: 8 a.m. a 10 p.m.",
    "Viernes y sábado: 8 a.m. a 11 p.m.",
    "Domingo: Cerrado",
  ]);
});

it("un día cerrado se salta, pero el turno de la noche anterior termina", () => {
  const noche = [0, 1, 2, 3, 4, 5, 6].map((dia) => ({ dia, abre: "18:00:00", cierra: "02:00:00" }));
  const con = (iso: string, cerrados: string[]) => estadoHorario(noche, "America/Hermosillo", new Date(`${iso}-07:00`), cerrados).texto;
  expect(con("2027-01-05T19:00:00", ["2027-01-05"])).toBe("Cerrado, abre mañana a las 6 p.m.");
  expect(con("2027-01-05T01:00:00", ["2027-01-05"])).toBe("Abierto hasta las 2 a.m.");
  expect(con("2027-01-06T01:00:00", ["2027-01-05"])).toBe("Cerrado, abre hoy a las 6 p.m.");
  const vacaciones = Array.from({ length: 12 }, (_, i) => `2027-01-${String(5 + i).padStart(2, "0")}`);
  expect(con("2027-01-05T19:00:00", vacaciones)).toBe("Cerrado, abre el domingo 17 de enero a las 6 p.m.");
});
