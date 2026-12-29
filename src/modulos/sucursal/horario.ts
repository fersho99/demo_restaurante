export type Horario = { dia: number; abre: string; cierra: string };

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const SEMANA = [1, 2, 3, 4, 5, 6, 0];
const minutos = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function hora12(hora: string) {
  const [h = 0, m = 0] = hora.split(":").map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "a.m." : "p.m."}`;
}

/** AAAA-MM-DD en la zona del restaurante. */
export const fechaEn = (zona: string, momento = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: zona }).format(momento);

export function sumarDias(fecha: string, dias: number) {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

const largo = new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
export const fechaLarga = (fecha: string) => largo.format(new Date(`${fecha}T00:00:00Z`)).replace(",", "");

/** Día (0 = domingo) y minutos transcurridos, en la zona del restaurante. */
export function ahoraEn(zona: string, momento = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: zona, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(momento)
      .map(({ type, value }) => [type, value]),
  );
  return {
    dia: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday ?? ""),
    minuto: Number(p.hour) * 60 + Number(p.minute),
  };
}

/** `cerrados`: días sueltos en que no abre. El turno que empezó la noche anterior sí termina. */
export function estadoHorario(horarios: Horario[], zona: string, momento = new Date(), cerrados: string[] = []) {
  const hoy = fechaEn(zona, momento);
  const cierra = (dias: number) => cerrados.includes(sumarDias(hoy, dias));
  const { dia, minuto } = ahoraEn(zona, momento);
  const ayer = (dia + 6) % 7;
  const vigente = horarios.find((h) => {
    const [desde, hasta] = [minutos(h.abre), minutos(h.cierra)];
    if (h.dia === dia && !cierra(0) && minuto >= desde && (minuto < hasta || hasta < desde)) return true;
    return h.dia === ayer && !cierra(-1) && hasta < desde && minuto < hasta;
  });
  if (vigente) return { abierto: true, texto: `Abierto hasta las ${hora12(vigente.cierra)}` };

  for (let i = 0; i <= 60; i++) {
    if (cierra(i)) continue;
    const d = (dia + i) % 7;
    const turno = horarios
      .filter((h) => h.dia === d && (i > 0 || minutos(h.abre) > minuto))
      .sort((a, b) => minutos(a.abre) - minutos(b.abre))[0];
    if (!turno) continue;
    const cuando = i === 0 ? "hoy" : i === 1 ? "mañana" : `el ${i <= 7 ? DIAS[d] : fechaLarga(sumarDias(hoy, i))}`;
    return { abierto: false, texto: `Cerrado, abre ${cuando} a las ${hora12(turno.abre)}` };
  }
  return { abierto: false, texto: "Cerrado" };
}

/** Junta días seguidos con el mismo horario: "Lunes a jueves". */
export function agruparHorarios(horarios: Horario[]) {
  const grupos: { dias: number[]; horas: string }[] = [];
  for (const dia of SEMANA) {
    const horas =
      horarios
        .filter((h) => h.dia === dia)
        .sort((a, b) => minutos(a.abre) - minutos(b.abre))
        .map((h) => `${hora12(h.abre)} a ${hora12(h.cierra)}`)
        .join(" y ") || "Cerrado";
    const ultimo = grupos.at(-1);
    if (ultimo?.horas === horas) ultimo.dias.push(dia);
    else grupos.push({ dias: [dia], horas });
  }
  return grupos.map(({ dias, horas }) => {
    const primero = DIAS[dias[0]!]!;
    const ultimo = DIAS[dias.at(-1)!]!;
    const nombre = dias.length === 1 ? primero : `${primero} ${dias.length === 2 ? "y" : "a"} ${ultimo}`;
    return { dias, nombre: mayuscula(nombre), horas };
  });
}
