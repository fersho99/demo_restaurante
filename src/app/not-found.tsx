import type { Metadata } from "next";
import { Boton } from "@/ui/boton";

export const metadata: Metadata = { title: "Página no encontrada" };

/** Direcciones que no existen en ninguna parte del sitio. */
export default function NoEncontrada() {
  return (
    <main className="grid min-h-svh content-center justify-items-start gap-4 bg-oscuro px-5 text-white md:px-10">
      <h1 className="titulo-2">Esta página no existe</h1>
      <p className="max-w-[40ch] text-lg">Revisa que la dirección esté bien escrita, o entra desde el inicio.</p>
      <Boton href="/" className="mt-4">Ir al inicio</Boton>
    </main>
  );
}
