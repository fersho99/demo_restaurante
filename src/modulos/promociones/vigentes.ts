type Vigencia = { dias: number[]; desde: string | null; hasta: string | null };

/** Quita las vencidas y pone primero las que aplican hoy. `fecha` es AAAA-MM-DD en la zona del restaurante. */
export function ordenarVigentes<T extends Vigencia>(promos: T[], dia: number, fecha: string): T[] {
  const aplica = (p: T) => p.dias.includes(dia) && (!p.desde || p.desde <= fecha);
  return promos.filter((p) => !p.hasta || p.hasta >= fecha).sort((a, b) => Number(aplica(b)) - Number(aplica(a)));
}
