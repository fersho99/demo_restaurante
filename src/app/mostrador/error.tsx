"use client";

import { Boton } from "@/ui/boton";

export default function Falla({ reset }: { reset: () => void }) {
  return (
    <main className="grid min-h-svh content-center justify-items-start gap-5 bg-oscuro px-5 text-white md:px-10">
      <h1 className="titulo-2">No pudimos abrir el mostrador</h1>
      <p className="text-lg">Revisa tu conexión e intenta de nuevo.</p>
      <Boton onClick={reset}>Intentar de nuevo</Boton>
    </main>
  );
}
