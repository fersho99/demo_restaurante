import { leerEstado } from "@/modulos/panel/sesion";
import { rutaDeEstado } from "@/modulos/personal/ruta";

export const dynamic = "force-dynamic";
export const GET = rutaDeEstado(leerEstado);
