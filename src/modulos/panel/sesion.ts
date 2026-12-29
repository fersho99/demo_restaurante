import "server-only";
import { crearSesion } from "@/modulos/personal/sesion";
import { type EstadoPanel, falloPanel } from "./datos";

export const { haySesion, leerCon, leerEstado, conPermiso, llamar, iniciar, terminar } = crearSesion<EstadoPanel>("panel", falloPanel);
