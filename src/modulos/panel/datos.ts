import { crearFallo, type Resultado } from "@/modulos/personal/resultado";

type Cuenta = { n: number; importe: number };
export type Dia = { fecha: string; mesas: number; llevar: number; efectivo: number; tarjeta: number; en_linea: number };
export type MeseroVenta = { nombre: string | null; venta: number; cuentas: number; segundos: number | null };
export type Rango = {
  dias: number; venta: number; antes: number | null; cuentas: number; efectivo: number; tarjeta: number; en_linea: number;
  horas: { hora: number; venta: number }[]; por_dia: Dia[]; meseros: MeseroVenta[]; llevar: { venta: number; cuentas: number };
  cocina: { pedidos: number; minutos: number | null; lentos: number; hora_lenta: number | null };
  platillos: { nombre: string; cantidad: number; venta: number }[];
  cancelados: Cuenta; anulados: Cuenta; sin_cobrar: Cuenta; no_vinieron: number;
};
export type Ahora = {
  abiertas: { n: number; saldo: number };
  lentos: { mesa: number | null; folio: number; minutos: number; piezas: number }[];
  avisos: { mesa: number; minutos: number }[];
  por_confirmar: { n: number; hora: string | null };
  agotados: string[];
  corte: { quien: string | null; hora: string; fecha: string; diferencia: number; nota: string | null } | null;
};
export type EstadoPanel = { yo: { nombre: string }; hoy: string; hora: string; ejemplos: boolean; rangos: Rango[]; ahora: Ahora };
export type ResultadoPanel = Resultado<EstadoPanel>;

export const falloPanel = crearFallo({ sin_permiso: "Esta pantalla es solo para el dueño." });

/** Una celda de Excel que empieza con estos signos se ejecuta como fórmula. */
const celda = (v: string | number) => {
  const t = typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
  return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
/** Un renglón por día. El BOM es para que Excel respete los acentos. */
export function paraContador(r: Rango, ejemplos: boolean) {
  const filas: (string | number)[][] = [
    ["Fecha", "Venta en mesas", "Venta para llevar y domicilio", "Venta total", "Cobrado en efectivo", "Cobrado con tarjeta", "Pagado en línea (prueba)"],
    ...r.por_dia.map((d) => [d.fecha, ...[d.mesas, d.llevar, d.mesas + d.llevar, d.efectivo, d.tarjeta, d.en_linea].map((n) => n.toFixed(2))]),
  ];
  if (ejemplos) filas.push(["Incluye ventas de ejemplo"]);
  return `\uFEFF${filas.map((f) => f.map(celda).join(",")).join("\r\n")}\r\n`;
}
