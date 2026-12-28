import "server-only";
import { crearSesion } from "@/modulos/personal/sesion";
import { type EstadoCocina, falloCocina } from "./datos";

export const { haySesion, leerCon, leerEstado, llamar, iniciar, terminar } = crearSesion<EstadoCocina>("cocina", falloCocina);
