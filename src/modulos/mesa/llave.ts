import "server-only";
import { cookies } from "next/headers";
import { SITIO } from "@/lib/sitio";

const NOMBRE = "mesa_llave";
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** La llave privada del celular vive en una cookie que el navegador no deja leer y que solo viaja a su propia mesa. */
export async function leerLlave() {
  const valor = (await cookies()).get(NOMBRE)?.value ?? "";
  return UUID.test(valor) ? valor : null;
}

const opciones = (codigo: string) => ({ path: `/m/${codigo}`, httpOnly: true, sameSite: "lax", secure: SITIO.startsWith("https://") }) as const;

export async function guardarLlave(codigo: string, llave: string) {
  (await cookies()).set(NOMBRE, llave, { ...opciones(codigo), maxAge: 60 * 60 * 14 });
}

export async function olvidarLlave(codigo: string) {
  (await cookies()).set(NOMBRE, "", { ...opciones(codigo), maxAge: 0 });
}
