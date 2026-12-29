import { z } from "zod";
import { limpiarLinea, limpiarParrafo } from "@/lib/texto";
import { limpiarTelefono } from "@/lib/telefono";

export type CategoriaPanel = { id: string; nombre: string; activa: boolean };
export type PlatilloPanel = {
  id: string; categoria_id: string; nombre: string; descripcion: string; precio: number; foto: string | null;
  activo: boolean; disponible: boolean; en_portada: boolean;
};
export type MenuPanel = { categorias: CategoriaPanel[]; platillos: PlatilloPanel[] };

export type Rol = "dueno" | "encargado" | "mesero" | "cocina" | "recepcion" | "caja" | "mostrador";
/** `editable`: si quien está viendo el panel puede cambiarla. Lo decide la base. */
export type Persona = { id: string; nombre: string; rol: Rol; activo: boolean; usuario: string | null; temporal: boolean; yo: boolean; editable: boolean };

export type Turno = { dia: number; abre: string; cierra: string };
export type Promocion = {
  id: string; titulo: string; descripcion: string; platillo_id: string | null; precio: number | null; dias: number[];
  desde: string | null; hasta: string | null; foto: string | null; activa: boolean;
};
export type PaginaPanel = {
  telefono: string; whatsapp: string; calle: string; colonia: string | null; ciudad: string; estado: string; codigo_postal: string | null;
  descripcion: string; titulo: string; foto: string | null; portada: string | null; zona_horaria: string;
  wifi: { red: string; clave: string | null } | null; horarios: Turno[];
  /** `reservas`: las que ya había para ese día. No se cancelan solas. */
  cerrados: { fecha: string; reservas: number }[]; promociones: Promocion[];
};

/** Qué hace cada puesto y en qué dirección entra. En la base, el gerente se llama `encargado`. */
export const PUESTOS: Record<Rol, { nombre: string; varios: string; hace: string; entra: string }> = {
  dueno: { nombre: "Dueño", varios: "Dueño", hace: "Ve las ventas y puede cambiar todo.", entra: "/panel" },
  encargado: { nombre: "Gerente", varios: "Gerentes", hace: "Cambia el menú, la página y el equipo. No ve las ventas.", entra: "/panel" },
  mesero: { nombre: "Mesero", varios: "Meseros", hace: "Abre mesas, toma pedidos y atiende los avisos.", entra: "/mesero" },
  cocina: { nombre: "Cocina", varios: "Cocina", hace: "Ve los pedidos y marca lo que se agotó.", entra: "/cocina" },
  recepcion: { nombre: "Recepción", varios: "Recepción", hace: "Lleva las reservaciones y la lista de espera.", entra: "/mostrador" },
  caja: { nombre: "Caja", varios: "Caja", hace: "Cobra, registra gastos y hace el corte.", entra: "/mostrador" },
  mostrador: { nombre: "Recepción y caja", varios: "Recepción y caja", hace: "Hace las dos cosas en la misma pantalla.", entra: "/mostrador" },
};
export const ROLES = ["encargado", "mesero", "cocina", "recepcion", "caja", "mostrador"] as const;

export const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
export const SEMANA = [1, 2, 3, 4, 5, 6, 0];

const id = z.uuid();
const linea = (max: number, falta: string) => z.string().max(max * 4).transform(limpiarLinea).pipe(z.string().regex(/[\p{L}\p{N}]/u, falta).max(max, `Máximo ${max} caracteres.`));
const parrafo = (max: number) => z.string().max(max * 4).transform((t) => limpiarParrafo(t).replace(/\n+/g, " ")).pipe(z.string().max(max, `Máximo ${max} caracteres.`));
const foto = z.string().max(500).nullable();
const fecha = z.iso.date();
const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Escribe la hora.");
const telefono = z.string().max(30).transform(limpiarTelefono).pipe(z.string().regex(/^[2-9]\d{9}$/, "Escribe los 10 números."));

export const esquemaCategoria = z.object({ id, nombre: linea(60, "Escribe el nombre."), activa: z.boolean(), despues: z.string().max(40) });
export const esquemaPlatillo = z.object({
  id, categoria_id: z.uuid("Elige una categoría."),
  nombre: linea(80, "Escribe el nombre."),
  descripcion: parrafo(300),
  precio: z.number("Escribe el precio.").min(0.01, "Escribe el precio.").max(99999, "Máximo $99,999."),
  foto, activo: z.boolean(), disponible: z.boolean(), despues: z.string().max(40),
});
export const esquemaPromocion = z.object({
  id, titulo: linea(80, "Escribe el título."), descripcion: parrafo(200),
  platillo_id: z.uuid().nullable(), precio: z.number("Escribe el precio.").min(0.01, "Escribe el precio.").nullable(),
  dias: z.array(z.number().int().min(0).max(6)).min(1, "Elige por lo menos un día.").max(7),
  desde: fecha.nullable(), hasta: fecha.nullable(), foto, activa: z.boolean(),
}).refine((p) => !p.desde || !p.hasta || p.hasta >= p.desde, { path: ["hasta"], message: "Debe ser después de la fecha en que empieza." });
export const esquemaHorario = z.array(z.object({ dia: z.number().int().min(0).max(6), abre: hora, cierra: hora })).max(21);
export const esquemaContacto = z.object({
  telefono, whatsapp: telefono, calle: linea(120, "Escribe la calle y el número."), colonia: z.string().max(320).transform(limpiarLinea).pipe(z.string().max(80, "Máximo 80 caracteres.")),
  ciudad: linea(60, "Escribe la ciudad."), estado: linea(60, "Escribe el estado."), codigo_postal: z.string().trim().regex(/^(\d{5})?$/, "Son 5 números."),
});
export const esquemaLocal = z.object({ descripcion: linea(200, "Escribe de qué es tu restaurante."), titulo: linea(80, "Escribe el título."), foto });
export const esquemaWifi = z.object({
  red: z.string().max(130).transform(limpiarLinea).pipe(z.string().min(1, "Escribe el nombre de la red.").max(32, "Máximo 32 caracteres.")),
  clave: z.string().regex(/^(.{8,63})?$/u, "De 8 a 63 caracteres, o vacía si es abierta."),
});
export const esquemaAlta = z.object({
  nombre: linea(60, "Escribe su nombre."),
  usuario: z.string().trim().toLowerCase().min(3, "Mínimo 3 letras.").max(30, "Máximo 30.").regex(/^[a-z0-9]+([.-][a-z0-9]+)*$/, "Solo letras sin acento, números, puntos o guiones."),
  rol: z.enum(ROLES, "Elige un puesto."),
});
export const esquemaPersona = z.object({ id, nombre: linea(60, "Escribe su nombre."), rol: z.enum(ROLES, "Elige un puesto."), activo: z.boolean() });

export const ACCIONES = [
  z.object({ tipo: z.literal("categoria"), datos: esquemaCategoria }),
  z.object({ tipo: z.literal("platillo"), datos: esquemaPlatillo }),
  z.object({ tipo: z.literal("promocion"), datos: esquemaPromocion }),
  z.object({ tipo: z.literal("horario"), datos: esquemaHorario }),
  z.object({ tipo: z.literal("dia"), fecha, cerrado: z.boolean() }),
  z.object({ tipo: z.literal("contacto"), datos: esquemaContacto }),
  z.object({ tipo: z.literal("local"), datos: esquemaLocal }),
  z.object({ tipo: z.literal("wifi"), datos: esquemaWifi.nullable() }),
  z.object({ tipo: z.literal("alta"), datos: esquemaAlta }),
  z.object({ tipo: z.literal("persona"), datos: esquemaPersona }),
  z.object({ tipo: z.literal("clave"), id }),
] as const;

/** Un aviso por campo, el primero que falló. */
export const fallasDe = (e: z.ZodError) => Object.fromEntries(e.issues.map((i) => [String(i.path[0]), i.message]).reverse()) as Record<string, string>;

/** El usuario que se propone al escribir el nombre: "José Luis Ruiz" es jose, y si ya existe, jose.luis o jose2. */
export function proponerUsuario(nombre: string, ocupados: (string | null)[]) {
  const partes = nombre.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9\s]/g, "").split(/\s+/).filter(Boolean);
  if (!partes.length) return "";
  const base = partes[0]!.slice(0, 20);
  const opciones = [base, ...(partes[1] ? [`${base}.${partes[1].slice(0, 9)}`] : []), ...Array.from({ length: 98 }, (_, i) => `${base}${i + 2}`)];
  return opciones.find((o) => o.length >= 3 && !ocupados.includes(o)) ?? "";
}
