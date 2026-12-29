import { z } from "zod";
import { sumar } from "@/lib/formato";
import { limpiarLinea } from "@/lib/texto";
import { crearFallo, type Resultado } from "@/modulos/personal/resultado";
import { ACCIONES, type MenuPanel, type PaginaPanel, type Persona } from "./administrar";

type Cuenta = { n: number; importe: number };
export type Dia = { fecha: string; mesas: number; llevar: number; efectivo: number; tarjeta: number; en_linea: number };
export type MeseroVenta = { nombre: string | null; venta: number; cuentas: number; segundos: number | null };
export type Rango = {
  dias: number; venta: number; antes: number | null; cuentas: number; efectivo: number; tarjeta: number; en_linea: number;
  horas: { hora: number; venta: number }[]; por_dia: Dia[]; meseros: MeseroVenta[]; llevar: { venta: number; cuentas: number };
  cocina: { pedidos: number; minutos: number | null; lentos: number; hora_lenta: number | null };
  platillos: { nombre: string; cantidad: number; venta: number }[];
  cancelados: Cuenta; anulados: Cuenta; sin_cobrar: Cuenta; no_vinieron: number;
  /** Efectivo que salió del cajón. Falta mientras no se aplique su migración. */
  gastos?: { importe: number; lista: GastoPanel[] };
};
export type GastoPanel = { id: string; importe: number; motivo: string; fecha: string; hora: string; quien: string | null; anulado: boolean; anulo: string | null };
export type Ahora = {
  abiertas: { n: number; saldo: number };
  lentos: { mesa: number | null; folio: number; minutos: number; piezas: number }[];
  avisos: { mesa: number; minutos: number }[];
  por_confirmar: { n: number; hora: string | null };
  agotados: string[];
  corte: { quien: string | null; hora: string; fecha: string; diferencia: number; nota: string | null } | null;
};
export type MesaPanel = { id: number; numero: number; nombre: string | null; asientos: number | null; zona: string | null; reservable: boolean; activa: boolean };
/** `dura`: minutos que se aparta una mesa; 0 es todo el turno. `sin_mesa`: reservaciones que no caben en ninguna libre. */
export type Sala = { zonas: string[]; dura: number; mesas: MesaPanel[]; sin_mesa: number };
/** `mesero` falso: solo caja cobra las mesas. */
export type QuienCobra = { mesero: boolean; hay_caja: boolean };
/** Solo al dueño le llegan `ejemplos`, `rangos`, `ahora`, `sala` y `cobro`. Lo demás falta mientras no se aplique su migración. */
export type EstadoPanel = {
  yo: { nombre: string }; hoy: string; hora: string; ejemplos?: boolean; rangos?: Rango[]; ahora?: Ahora; sala?: Sala; cobro?: QuienCobra;
  menu?: MenuPanel; equipo?: Persona[]; pagina?: PaginaPanel;
};
export type ResultadoPanel = Resultado<EstadoPanel>;

export const falloPanel = crearFallo({
  sin_permiso: "Esta pantalla es solo para el dueño y el gerente.",
  numero_repetido: "Ya hay una mesa con ese número. Revisa también las desactivadas.",
  mesa_ocupada: "Esa mesa tiene una cuenta abierta. Ciérrala antes de desactivarla.",
  mesa_invalida: "Esa mesa ya no existe.",
  zona_invalida: "Esa zona ya no está disponible. Recarga la página.",
  datos_invalidos: "Algún dato no es válido. Revísalo y vuelve a guardar.",
  categoria_repetida: "Ya hay una categoría con ese nombre. Revisa también las ocultas.",
  categoria_invalida: "Esa categoría ya no existe. Elige otra.",
  platillo_no_existe: "Ese platillo ya no existe. Elige otro.",
  promocion_no_baja: "El precio de la promoción debe ser menor que el normal.",
  horario_encimado: "Hay dos turnos que se enciman. Revisa las horas.",
  sin_horario: "Deja por lo menos un día abierto. Si vas a cerrar unos días, usa Días cerrados.",
  fecha_invalida: "Elige una fecha de hoy en adelante, máximo a un año.",
  usuario_repetido: "Ese usuario ya existe. Prueba con otro.",
  puesto_no_permitido: "No puedes cambiar a esa persona ni dar ese puesto.",
  persona_invalida: "Esa persona ya no tiene acceso. Recarga la página.",
});

export const DURACIONES = [{ minutos: 120, texto: "2 horas" }, { minutos: 180, texto: "3 horas" }, { minutos: 240, texto: "4 horas" }, { minutos: 0, texto: "Todo el turno" }];

export const esquemaMesa = z.object({
  id: z.number().int().positive().nullable(),
  numero: z.number().int().min(1, "Escribe el número.").max(9999, "Máximo 9999."),
  nombre: z.string().max(80).transform(limpiarLinea).pipe(z.string().max(40, "Máximo 40 caracteres.")),
  asientos: z.number().int().min(1, "¿Cuántos caben?").max(60, "Máximo 60."),
  zona: z.string().min(1, "Elige una zona.").max(40),
  reservable: z.boolean(),
  activa: z.boolean(),
});
export const esquemaAccion = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("mesa"), datos: esquemaMesa }),
  z.object({ tipo: z.literal("apartar"), minutos: z.literal(DURACIONES.map((d) => d.minutos)) }),
  z.object({ tipo: z.literal("cobro"), mesero: z.boolean() }),
  ...ACCIONES,
]);
export type Accion = z.input<typeof esquemaAccion>;

/** Una celda de Excel que empieza con estos signos se ejecuta como fórmula. */
const celda = (v: string | number) => {
  const t = typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
  return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
/** Un renglón por día. El BOM es para que Excel respete los acentos. */
export function paraContador(r: Rango, ejemplos: boolean) {
  const filas: (string | number)[][] = [
    ["Fecha", "Venta en mesas", "Venta para llevar y domicilio", "Venta total", "Cobrado en efectivo", "Cobrado con tarjeta", "Pagado en línea (prueba)", ...(r.gastos ? ["Gastos de caja"] : [])],
    ...r.por_dia.map((d) => [d.fecha, ...[d.mesas, d.llevar, d.mesas + d.llevar, d.efectivo, d.tarjeta, d.en_linea, ...(r.gastos ? [sumar(r.gastos.lista.filter((g) => g.fecha === d.fecha && !g.anulado).map((g) => g.importe))] : [])].map((n) => n.toFixed(2))]),
  ];
  if (ejemplos) filas.push(["Incluye ventas de ejemplo"]);
  return `\uFEFF${filas.map((f) => f.map(celda).join(",")).join("\r\n")}\r\n`;
}
