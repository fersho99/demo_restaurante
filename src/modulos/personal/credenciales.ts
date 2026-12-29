import { z } from "zod";
import type { Fallo } from "./resultado";

/** Supabase Auth pide un correo. A quien entra con usuario se le completa con un dominio reservado, que nadie puede registrar. */
export const correoDe = (usuario: string) => (usuario.includes("@") ? usuario : `${usuario.normalize("NFD").replace(/\p{M}/gu, "")}@equipo.internal`);

export const LARGO_CLAVE = 8;
export const credenciales = z.object({
  correo: z.string().trim().toLowerCase().min(1).transform(correoDe).pipe(z.email().max(200)),
  clave: z.string().min(1).max(200),
  /** La que elige quien entró con una temporal. Supabase solo toma en cuenta los primeros 72 caracteres. */
  nueva: z.string().min(LARGO_CLAVE).max(72).optional(),
});
export type Credenciales = z.output<typeof credenciales>;
export const FALTAN: Fallo = { ok: false, codigo: "credenciales", mensaje: "Escribe tu usuario y tu contraseña." };
