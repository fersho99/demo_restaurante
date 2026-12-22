"use client";

import { Boton } from "@/ui/boton";

export default function Falla({ reset }: { reset: () => void }) {
  return (
    <div className="grid min-h-svh content-center justify-items-start gap-5 px-5 md:px-10">
      <h1 className="titulo-2">No pudimos cargar esta página</h1>
      <p>Revisa tu conexión e intenta de nuevo.</p>
      <Boton onClick={reset}>Intentar de nuevo</Boton>
    </div>
  );
}
