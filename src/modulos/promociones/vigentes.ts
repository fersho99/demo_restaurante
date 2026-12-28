import { fechaLarga, sumarDias } from "@/modulos/reservas/horas";

type Vigencia = { dias: number[]; desde: string | null; hasta: string | null };

const aplica = (p: Vigencia, dia: number, fecha: string) => p.dias.includes(dia) && (!p.desde || p.desde <= fecha) && (!p.hasta || p.hasta >= fecha);

/** Quita las vencidas y pone primero las que aplican hoy. `fecha` es AAAA-MM-DD en la zona del restaurante. */
export function ordenarVigentes<T extends Vigencia>(promos: T[], dia: number, fecha: string): T[] {
  return promos.filter((p) => !p.hasta || p.hasta >= fecha).sort((a, b) => Number(aplica(b, dia, fecha)) - Number(aplica(a, dia, fecha)));
}

/** "mañana", "el viernes" o "el viernes 5 de marzo". Vacío si aplica hoy o ya no vuelve. */
export function cuandoVuelve(p: Vigencia, dia: number, fecha: string) {
  for (let i = 0; i < 370; i++) {
    const f = sumarDias(fecha, i);
    if (!aplica(p, (dia + i) % 7, f)) continue;
    if (i === 0) return "";
    return i === 1 ? "mañana" : `el ${i < 7 ? fechaLarga(f).split(" ")[0] : fechaLarga(f)}`;
  }
  return "";
}
