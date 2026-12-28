import { describe, expect, it } from "vitest";
import type { MesaSala, Recepcion, Reserva } from "./datos";
import { chocan, mayorGrupo, mesasPorHora, seAlargan } from "./sala";

const HOY = "2027-01-04";
const mesa = (id: number, asientos: number, extra: Partial<MesaSala> = {}): MesaSala => ({ id, numero: id, nombre: null, ocupada: false, asientos, zona: "Salón", reservable: true, hasta: null, ...extra });
const reserva = (id: string, hora: string, mesa_id: number | null, extra: Partial<Reserva> = {}): Reserva => ({
  id, folio: 1, estado: "confirmada", nombre: id, telefono: "6620000000", personas: 4, fecha: HOY, hora, zona: "Salón", nota: null, anticipo: 0, origen: "web", mesa_id, mesa: mesa_id, espera: null, tarde: -20, ...extra,
});
const sala = (mesas: MesaSala[], reservas: Reserva[], dura = 180): Recepcion => ({ hoy: HOY, cupo: null, por_mesas: true, dura, lista: [], mesas, reservas });
const a = (hora: string, fecha = HOY) => ({ fecha, hora });

describe("cuándo chocan dos reservaciones", () => {
  it("por horas, también al cruzar la medianoche", () => {
    expect([chocan(a("19:00"), a("21:30"), 180), chocan(a("19:00"), a("22:00"), 180), chocan(a("23:30"), a("00:30", "2027-01-05"), 120)]).toEqual([true, false, true]);
  });
  it("por turno: una en la comida y otra en la cena, con dos horas de por medio", () => {
    expect([chocan(a("13:00"), a("17:30"), 0), chocan(a("14:00"), a("19:00"), 0), chocan(a("17:30"), a("18:30"), 0), chocan(a("18:00"), a("23:30"), 0)]).toEqual([true, false, true, true]);
    expect(chocan(a("20:00"), a("00:30", "2027-01-05"), 0)).toBe(true);
  });
});

it("el grupo más grande no cuenta mesas apartadas, ocupadas ni las que no se reservan", () => {
  const rec = sala([mesa(1, 2), mesa(2, 4), mesa(3, 6, { ocupada: true, hasta: `${HOY}T21:00` }), mesa(4, 10), mesa(5, 12, { reservable: false })], [reserva("Ana", "20:00", 4)]);
  expect([mayorGrupo(rec, a("20:30")), mayorGrupo(rec, a("21:30")), mayorGrupo(rec, a("14:00", "2027-01-05"))]).toEqual([4, 6, 10]);
});

describe("cuando una mesa se alarga", () => {
  const ocupada = mesa(5, 4, { ocupada: true, hasta: `${HOY}T22:30` });
  it("propone la vacía más chica donde caben, y su zona si no sobran asientos", () => {
    const rec = sala([mesa(1, 2), ocupada, mesa(6, 4, { zona: "Terraza" }), mesa(7, 6), mesa(8, 6)], [reserva("Luis", "22:00", 5), reserva("Eva", "21:00", 8)]);
    expect(seAlargan(rec).map((x) => [x.reserva.id, x.mesa.numero, x.otras.map((m) => m.numero)])).toEqual([["Luis", 5, [7, 6]]]);
  });
  it("no da una mesa grande a dos personas solo por ser de su zona", () => {
    const rec = sala([ocupada, mesa(1, 8, { zona: "Salón" }), mesa(2, 4, { zona: "Terraza" })], [reserva("Luis", "22:00", 5, { personas: 2 })]);
    expect(seAlargan(rec)[0]!.otras.map((m) => m.numero)).toEqual([2, 1]);
  });
  it("no avisa con mucha anticipación, ni si la mesa ya se desocupó o ya llegaron", () => {
    expect(seAlargan(sala([ocupada], [reserva("Luis", "22:00", 5, { tarde: -31 })]))).toEqual([]);
    expect(seAlargan(sala([mesa(5, 4)], [reserva("Luis", "22:00", 5)]))).toEqual([]);
    expect(seAlargan(sala([ocupada], [reserva("Luis", "22:00", 5, { estado: "cumplida" })]))).toEqual([]);
  });
  it("si no hay otra, lo dice con la lista vacía", () => expect(seAlargan(sala([ocupada], [reserva("Luis", "22:00", 5)]))[0]!.otras).toEqual([]));
});

it("cuenta las mesas apartadas hora por hora, sin las que no se reservan ni las reservaciones sin mesa", () => {
  const mesas = [mesa(1, 4), mesa(2, 4), mesa(3, 4, { reservable: false })];
  const dia = [reserva("Ana", "13:30", 1), reserva("Luis", "15:00", 2), reserva("Eva", "16:30", 1), reserva("Sin mesa", "15:00", null), reserva("Otra", "15:00", 3)];
  expect(mesasPorHora(sala(mesas, dia), HOY)).toEqual([{ hora: 13, n: 1 }, { hora: 14, n: 1 }, { hora: 15, n: 2 }, { hora: 16, n: 2 }]);
  expect(mesasPorHora(sala(mesas, [reserva("Ana", "13:00", 1), reserva("Luis", "20:00", 2)], 0), HOY).map((h) => h.hora)).toEqual([13, 14, 15, 16, 17, 20]);
});
