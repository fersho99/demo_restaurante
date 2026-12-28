import type { MesaSala, Recepcion, Reserva } from "./datos";

/** Minutos antes de la reservación en que se avisa que su mesa sigue ocupada. */
const AVISAR = 30;
const HORA = 60;

type Momento = { fecha: string; hora: string };
/** Horas del restaurante, en minutos. No son horas del navegador. */
const enMinutos = (texto: string) => Date.parse(`${texto}:00Z`) / 60_000;
const minutoDe = (m: Momento) => enMinutos(`${m.fecha}T${m.hora}`);
/** Comida o cena, igual que en la base: el día termina a las 5 a.m. y la cena empieza a las 6 p.m. */
const turnoDe = (minuto: number) => {
  const m = minuto - 5 * HORA;
  return `${Math.floor(m / (24 * HORA))}-${m % (24 * HORA) < 13 * HORA}`;
};
/** Si dos reservaciones no pueden usar la misma mesa. `dura` en 0 es todo el turno. */
export function chocan(a: Momento, b: Momento, dura: number) {
  const [x, y] = [minutoDe(a), minutoDe(b)];
  return Math.abs(x - y) < (dura || 2 * HORA) || (!dura && turnoDe(x) === turnoDe(y));
}

const viva = (r: Reserva) => r.estado === "pendiente" || r.estado === "confirmada";

/** La reservación que ya tiene apartada esa mesa cerca de ese momento. */
export const apartadaPara = (rec: Recepcion, mesa: number, cuando: Momento, menos?: string) =>
  rec.reservas.find((r) => r.mesa_id === mesa && r.id !== menos && viva(r) && chocan(r, cuando, rec.dura));

export const cabe = (m: MesaSala, personas: number) => (m.asientos ?? Infinity) >= personas;

const libre = (rec: Recepcion, m: MesaSala, cuando: Momento, menos?: string) =>
  (!m.hasta || enMinutos(m.hasta) <= minutoDe(cuando)) && !apartadaPara(rec, m.id, cuando, menos);

/** El grupo más grande al que todavía se le puede apartar mesa. */
export const mayorGrupo = (rec: Recepcion, cuando: Momento) =>
  Math.max(0, ...rec.mesas.filter((m) => m.reservable && m.asientos && libre(rec, m, cuando)).map((m) => m.asientos!));

/** Igual que en la base: su zona va primero solo si ahí no sobran muchos asientos. */
const ideal = (m: MesaSala, r: Reserva) => m.zona === r.zona && m.asientos! <= Math.max(r.personas + 2, 4);

/** Reservaciones que están por llegar y cuya mesa sigue ocupada, con las mesas vacías donde caben. */
export const seAlargan = (rec: Recepcion) =>
  rec.reservas.flatMap((r) => {
    const mesa = rec.mesas.find((m) => m.id === r.mesa_id);
    if (r.fecha !== rec.hoy || !viva(r) || r.tarde < -AVISAR || !mesa?.ocupada) return [];
    const otras = rec.mesas
      .filter((m) => !m.ocupada && m.asientos && cabe(m, r.personas) && !apartadaPara(rec, m.id, r, r.id))
      .sort((a, b) => Number(ideal(b, r)) - Number(ideal(a, r)) || a.asientos! - b.asientos! || Number(b.zona === r.zona) - Number(a.zona === r.zona));
    return [{ reserva: r, mesa, otras }];
  });

/** Cuántas de las mesas que se reservan están apartadas en cada hora de reloj, de la primera a la última reservación. */
export function mesasPorHora(rec: Recepcion, fecha: string) {
  const seReservan = new Set(rec.mesas.filter((m) => m.reservable && m.asientos).map((m) => m.id));
  const dia = rec.reservas.filter((r) => r.fecha === fecha && r.estado !== "no_vino" && r.mesa_id && seReservan.has(r.mesa_id));
  if (!dia.length) return [];
  const horas = dia.map((r) => Number(r.hora.slice(0, 2)));
  const desde = Math.min(...horas);
  return Array.from({ length: Math.max(...horas) - desde + 1 }, (_, i) => {
    const hora = desde + i;
    const [inicio, fin] = [minutoDe({ fecha, hora: `${String(hora).padStart(2, "0")}:00` }), HORA];
    // Una misma mesa puede tener dos reservaciones en la hora: una que termina y otra que llega.
    const n = new Set(dia.filter((r) => {
      const llega = minutoDe(r);
      return llega < inicio + fin && (rec.dura ? llega + rec.dura > inicio : turnoDe(llega) === turnoDe(inicio));
    }).map((r) => r.mesa_id)).size;
    return { hora, n };
  }).filter((h) => h.n);
}
