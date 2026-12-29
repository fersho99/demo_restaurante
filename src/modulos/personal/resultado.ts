/** Las pantallas del personal. Cada una tiene su sesión, su dirección y su sonido. */
export type Zona = "mesero" | "cocina" | "mostrador" | "panel";

export type Fallo = { ok: false; codigo: string; mensaje: string };
export type Leido<E> = { ok: true; estado: E } | Fallo;
/** `clave`: la contraseña temporal recién creada. Solo viaja una vez, a quien la pidió. */
export type Resultado<E> = { ok: true; estado?: E; clave?: string } | Fallo;

const COMUNES: Record<string, string> = {
  sin_sesion: "Tu sesión terminó. Vuelve a entrar.",
  sin_permiso: "Tu cuenta no tiene acceso a esta pantalla. Pide al gerente que te agregue.",
  solo_encargado: "Eso solo lo puede hacer el gerente.",
  clave_temporal: "Elige tu propia contraseña para continuar.",
  no_activada: "Esta pantalla todavía no está activada en la base de datos.",
};
export const crearFallo = (propios: Record<string, string>) => (codigo: string): Fallo => ({
  ok: false, codigo, mensaje: propios[codigo] ?? COMUNES[codigo] ?? "No se pudo completar. Intenta de nuevo.",
});
export const SIN_RED: Fallo = { ok: false, codigo: "conexion", mensaje: "No hay conexión. Intenta de nuevo; nada se va a duplicar." };
