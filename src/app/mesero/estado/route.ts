import { leerEstado } from "@/modulos/mesero/sesion";
import { rutaDeEstado } from "@/modulos/personal/ruta";

export const dynamic = "force-dynamic";
export const GET = rutaDeEstado(leerEstado);
