import { z } from "zod";
import type { Fallo } from "./resultado";

export const credenciales = z.object({ correo: z.string().trim().toLowerCase().pipe(z.email().max(200)), clave: z.string().min(1).max(200) });
export const FALTAN: Fallo = { ok: false, codigo: "credenciales", mensaje: "Escribe tu correo y tu contraseña." };
