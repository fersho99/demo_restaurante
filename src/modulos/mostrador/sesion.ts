import "server-only";
import { crearSesion } from "@/modulos/personal/sesion";
import { type EstadoMostrador, falloMostrador } from "./datos";

export const { haySesion, leerCon, leerEstado, llamar, iniciar, terminar } = crearSesion<EstadoMostrador>("mostrador", falloMostrador);
