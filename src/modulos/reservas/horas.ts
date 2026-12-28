import { ahoraEn, type Horario } from "@/modulos/sucursal/horario";

const minutos = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));
const texto = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** AAAA-MM-DD en la zona del restaurante. */
export const fechaEn = (zona: string, momento = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: zona }).format(momento);

export function sumarDias(fecha: string, dias: number) {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Cada media hora, desde que abre hasta una hora antes de cerrar. Hoy, solo las que faltan. */
export function horasPara(fecha: string, horarios: Horario[], zona: string, momento = new Date()) {
  const dia = new Date(`${fecha}T00:00:00Z`).getUTCDay();
  const desde = fecha === fechaEn(zona, momento) ? ahoraEn(zona, momento).minuto : -1;
  const horas = new Set<number>();
  for (const h of horarios.filter((x) => x.dia === dia)) {
    const abre = minutos(h.abre);
    const cierra = minutos(h.cierra) > abre ? minutos(h.cierra) : 24 * 60 + minutos(h.cierra);
    for (let m = Math.ceil(abre / 30) * 30; m <= cierra - 60 && m < 24 * 60; m += 30) if (m > desde) horas.add(m);
  }
  return [...horas].sort((a, b) => a - b).map(texto);
}

/** El grupo más grande que cabe a cada hora; la que no viene no tiene límite. `maximo`: los asientos de la mesa más grande. */
export type LugaresDelDia = { maximo: number | null; lugares: Record<string, number> };
export const libresEn = (dia: LugaresDelDia | undefined, hora: string) => dia?.lugares[hora] ?? Infinity;

const largo = new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
export const fechaLarga = (fecha: string) => largo.format(new Date(`${fecha}T00:00:00Z`)).replace(",", "");
