import "server-only";
import { crearSesion } from "@/modulos/personal/sesion";
import { type EstadoMesero, falloMesero } from "./datos";

export const { haySesion, leerCon, leerEstado, llamar, iniciar, terminar } = crearSesion<EstadoMesero>("mesero", falloMesero);
